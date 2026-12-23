-- T29: student quiz access, server-side grading, review after pass, and course completion with quizzes.

create or replace function public.module_videos_completed(p_section_id uuid)
returns boolean language sql stable security definer set search_path = public, auth as $$
  select not exists (
    select 1
    from public.lessons l
    where l.section_id = p_section_id
      and l.archived_at is null
      and not exists (
        select 1
        from public.lesson_progress lp
        where lp.lesson_id = l.id
          and lp.user_id = auth.uid()
          and lp.is_completed
      )
  );
$$;

create or replace function public.recompute_course_progress(p_user_id uuid, p_course_id uuid)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare
  v_total int;
  v_completed int;
  v_percent int;
  v_quizzes_ok boolean;
  v_complete boolean;
  v_completed_at timestamptz;
begin
  select count(*) into v_total
  from public.lessons l
  join public.course_sections s on s.id = l.section_id
  where s.course_id = p_course_id
    and s.archived_at is null
    and l.archived_at is null;

  select count(*) into v_completed
  from public.lesson_progress lp
  join public.lessons l on l.id = lp.lesson_id
  join public.course_sections s on s.id = l.section_id
  where s.course_id = p_course_id
    and s.archived_at is null
    and l.archived_at is null
    and lp.user_id = p_user_id
    and lp.is_completed;

  v_percent := case when v_total = 0 then 0 else round(v_completed * 100.0 / v_total)::int end;

  v_quizzes_ok := not exists (
    select 1
    from public.quizzes q
    join public.course_sections s on s.id = q.section_id
    where s.course_id = p_course_id
      and s.archived_at is null
      and q.is_active
      and not exists (
        select 1
        from public.quiz_attempts a
        where a.quiz_id = q.id
          and a.user_id = p_user_id
          and a.passed
      )
  );

  v_complete := v_percent = 100 and v_quizzes_ok;

  insert into public.course_progress (user_id, course_id, progress_percent, completed_at, updated_at)
  values (p_user_id, p_course_id, v_percent, case when v_complete then now() else null end, now())
  on conflict (user_id, course_id) do update
    set progress_percent = excluded.progress_percent,
        completed_at = case
          when v_complete then coalesce(public.course_progress.completed_at, now())
          else null
        end,
        updated_at = now()
  returning completed_at into v_completed_at;

  return jsonb_build_object(
    'progress_percent', v_percent,
    'course_completed', v_complete,
    'completed_at', v_completed_at
  );
end;
$$;

create or replace function public.save_lesson_progress(p_lesson_id uuid, p_watched_seconds integer)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare
  v_duration int;
  v_course uuid;
  v_done boolean;
  v_progress jsonb;
begin
  select l.duration_seconds, c.id into v_duration, v_course
  from public.lessons l
  join public.course_sections s on s.id = l.section_id
  join public.courses c on c.id = s.course_id
  where l.id = p_lesson_id
    and l.archived_at is null
    and s.archived_at is null
    and c.status = 'published';

  if v_course is null then raise exception 'Pelajaran tidak ditemukan'; end if;
  if not public.has_course_access(v_course) then raise exception 'Tidak punya akses kursus'; end if;
  if v_duration <= 0 then raise exception 'Pelajaran belum memiliki durasi'; end if;

  v_done := p_watched_seconds >= ceil(0.9 * v_duration);

  insert into public.lesson_progress
    (user_id, lesson_id, watched_seconds, is_completed, last_position_seconds, completed_at)
  values
    (auth.uid(), p_lesson_id, greatest(p_watched_seconds, 0), v_done, greatest(p_watched_seconds, 0),
     case when v_done then now() else null end)
  on conflict (user_id, lesson_id) do update
    set watched_seconds = excluded.watched_seconds,
        last_position_seconds = excluded.last_position_seconds,
        is_completed = lesson_progress.is_completed or excluded.is_completed,
        completed_at = coalesce(lesson_progress.completed_at, excluded.completed_at),
        updated_at = now();

  v_progress := public.recompute_course_progress(auth.uid(), v_course);

  return jsonb_build_object(
    'progress_percent', (v_progress->>'progress_percent')::int,
    'lesson_completed', v_done,
    'course_completed', coalesce((v_progress->>'course_completed')::boolean, false)
  );
end;
$$;

create or replace function public.student_quiz_overview(p_section_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare
  v_course uuid;
  v_quiz public.quizzes;
  v_video_total int := 0;
  v_video_completed int := 0;
  v_locked boolean;
  v_attempts jsonb;
  v_passed boolean := false;
  v_best int;
begin
  if auth.uid() is null then raise exception 'Akses ditolak'; end if;

  select c.id into v_course
  from public.course_sections s
  join public.courses c on c.id = s.course_id
  where s.id = p_section_id
    and s.archived_at is null
    and c.status = 'published';

  if v_course is null then raise exception 'Modul tidak ditemukan'; end if;
  if not public.has_course_access(v_course) then raise exception 'Tidak punya akses kuis'; end if;

  select * into v_quiz
  from public.quizzes q
  where q.section_id = p_section_id and q.is_active;

  select count(*) into v_video_total
  from public.lessons l
  where l.section_id = p_section_id and l.archived_at is null;

  select count(*) into v_video_completed
  from public.lessons l
  join public.lesson_progress lp
    on lp.lesson_id = l.id and lp.user_id = auth.uid() and lp.is_completed
  where l.section_id = p_section_id and l.archived_at is null;

  v_locked := v_video_completed < v_video_total;

  if v_quiz.id is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id,
      'score', a.score,
      'passed', a.passed,
      'submitted_at', a.submitted_at
    ) order by a.submitted_at desc, a.id desc), '[]'::jsonb)
    into v_attempts
    from public.quiz_attempts a
    where a.quiz_id = v_quiz.id and a.user_id = auth.uid();

    select exists (
      select 1 from public.quiz_attempts a
      where a.quiz_id = v_quiz.id and a.user_id = auth.uid() and a.passed
    ) into v_passed;

    select max(a.score) into v_best
    from public.quiz_attempts a
    where a.quiz_id = v_quiz.id and a.user_id = auth.uid();
  else
    v_attempts := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'locked', v_locked,
    'has_active_quiz', v_quiz.id is not null,
    'videos_total', v_video_total,
    'videos_completed', v_video_completed,
    'quiz', case
      when v_quiz.id is not null and not v_locked then jsonb_build_object(
        'id', v_quiz.id,
        'section_id', v_quiz.section_id,
        'title', v_quiz.title,
        'passing_score', v_quiz.passing_score
      )
      else null
    end,
    'attempts', v_attempts,
    'passed', v_passed,
    'best_score', v_best
  );
end;
$$;

create or replace function public.student_quiz_detail(p_section_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare
  v_overview jsonb;
  v_quiz_id uuid;
  v_questions jsonb;
begin
  v_overview := public.student_quiz_overview(p_section_id);

  if coalesce((v_overview->>'locked')::boolean, true) then
    raise exception 'Selesaikan semua video modul terlebih dahulu';
  end if;
  if v_overview->'quiz' is null or v_overview->>'quiz' = 'null' then
    raise exception 'Kuis tidak ditemukan';
  end if;

  v_quiz_id := (v_overview->'quiz'->>'id')::uuid;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', qq.id,
    'question_text', qq.question_text,
    'order_index', qq.order_index,
    'options', coalesce((
      select jsonb_agg(jsonb_build_object('key', opt->>'key', 'text', opt->>'text') order by ord)
      from jsonb_array_elements(qq.options) with ordinality as t(opt, ord)
    ), '[]'::jsonb)
  ) order by qq.order_index, qq.created_at), '[]'::jsonb)
  into v_questions
  from public.quiz_questions qq
  where qq.quiz_id = v_quiz_id;

  return v_overview || jsonb_build_object('questions', v_questions);
end;
$$;

create or replace function public.student_quiz_attempt_review(p_attempt_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare
  v_attempt public.quiz_attempts;
  v_course uuid;
  v_questions jsonb;
  v_quiz_title text;
begin
  if auth.uid() is null then raise exception 'Akses ditolak'; end if;

  select a.* into v_attempt
  from public.quiz_attempts a
  where a.id = p_attempt_id and a.user_id = auth.uid();

  if v_attempt.id is null then raise exception 'Percobaan tidak ditemukan'; end if;

  select c.id, q.title into v_course, v_quiz_title
  from public.quizzes q
  join public.course_sections s on s.id = q.section_id
  join public.courses c on c.id = s.course_id
  where q.id = v_attempt.quiz_id
    and s.archived_at is null
    and c.status = 'published';

  if v_course is null then raise exception 'Percobaan tidak ditemukan'; end if;
  if not public.has_course_access(v_course) then raise exception 'Tidak punya akses kuis'; end if;

  if not exists (
    select 1 from public.quiz_attempts a
    where a.quiz_id = v_attempt.quiz_id
      and a.user_id = auth.uid()
      and a.passed
  ) then
    raise exception 'Pembahasan terkunci sampai kamu lulus kuis';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'question_id', qq.id,
    'question_text', qq.question_text,
    'order_index', qq.order_index,
    'options', coalesce((
      select jsonb_agg(jsonb_build_object('key', opt->>'key', 'text', opt->>'text') order by ord)
      from jsonb_array_elements(qq.options) with ordinality as t(opt, ord)
    ), '[]'::jsonb),
    'selected_option_key', aa.selected_option_key,
    'is_correct', aa.is_correct,
    'correct_option_key', k.correct_option_key,
    'explanation', k.explanation
  ) order by qq.order_index, qq.created_at), '[]'::jsonb)
  into v_questions
  from public.quiz_attempt_answers aa
  join public.quiz_questions qq on qq.id = aa.question_id
  left join public.quiz_answer_keys k on k.question_id = qq.id
  where aa.attempt_id = v_attempt.id;

  return jsonb_build_object(
    'attempt', jsonb_build_object(
      'id', v_attempt.id,
      'score', v_attempt.score,
      'passed', v_attempt.passed,
      'submitted_at', v_attempt.submitted_at
    ),
    'quiz', jsonb_build_object('id', v_attempt.quiz_id, 'title', v_quiz_title),
    'questions', v_questions
  );
end;
$$;

create or replace function public.submit_quiz(p_quiz_id uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare
  v_section uuid;
  v_course uuid;
  v_passing int;
  v_total int;
  v_correct int;
  v_score int;
  v_attempt uuid;
  v_progress jsonb;
begin
  if auth.uid() is null then raise exception 'Akses ditolak'; end if;

  select q.section_id, c.id, q.passing_score
  into v_section, v_course, v_passing
  from public.quizzes q
  join public.course_sections s on s.id = q.section_id
  join public.courses c on c.id = s.course_id
  where q.id = p_quiz_id
    and q.is_active
    and s.archived_at is null
    and c.status = 'published';

  if v_course is null then raise exception 'Kuis tidak ditemukan atau tidak aktif'; end if;
  if not public.has_course_access(v_course) then raise exception 'Tidak punya akses kuis'; end if;
  if not public.module_videos_completed(v_section) then
    raise exception 'Selesaikan semua video modul terlebih dahulu';
  end if;

  select count(*) into v_total from public.quiz_questions where quiz_id = p_quiz_id;
  if v_total = 0 then raise exception 'Kuis belum memiliki soal'; end if;

  select count(*) into v_correct
  from public.quiz_questions qq
  join public.quiz_answer_keys k on k.question_id = qq.id
  where qq.quiz_id = p_quiz_id
    and (p_answers ->> (qq.id::text)) = k.correct_option_key;

  v_score := round(v_correct * 100.0 / v_total)::int;

  insert into public.quiz_attempts (quiz_id, user_id, score, passed)
  values (p_quiz_id, auth.uid(), v_score, v_score >= v_passing)
  returning id into v_attempt;

  insert into public.quiz_attempt_answers (attempt_id, question_id, selected_option_key, is_correct)
  select v_attempt, qq.id,
         p_answers ->> (qq.id::text),
         coalesce((p_answers ->> (qq.id::text)) = k.correct_option_key, false)
  from public.quiz_questions qq
  left join public.quiz_answer_keys k on k.question_id = qq.id
  where qq.quiz_id = p_quiz_id;

  v_progress := public.recompute_course_progress(auth.uid(), v_course);

  return jsonb_build_object(
    'score', v_score,
    'passed', v_score >= v_passing,
    'attempt_id', v_attempt,
    'passing_score', v_passing,
    'course_completed', coalesce((v_progress->>'course_completed')::boolean, false)
  );
end;
$$;

create or replace function public.issue_certificate(p_user_id uuid, p_course_id uuid)
returns uuid language plpgsql security definer set search_path = public, auth as $$
declare
  v_id uuid;
begin
  if not (auth.uid() = p_user_id or public.is_admin() or auth.role() = 'service_role') then
    raise exception 'Akses ditolak';
  end if;

  perform public.recompute_course_progress(p_user_id, p_course_id);

  if not exists (
    select 1 from public.course_progress
    where user_id = p_user_id and course_id = p_course_id
      and progress_percent = 100
      and completed_at is not null
  ) then
    raise exception 'Kursus belum selesai';
  end if;

  select id into v_id from public.certificates
  where user_id = p_user_id and course_id = p_course_id;
  if v_id is not null then return v_id; end if;

  insert into public.certificates (user_id, course_id, certificate_number)
  values (
    p_user_id, p_course_id,
    'STV-' || to_char(now(), 'YYYY') || '-' || upper(substr(md5(random()::text), 1, 8))
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- Student quizzes and questions stay hidden until all module videos are completed.
drop policy if exists quizzes_read on public.quizzes;
create policy quizzes_read on public.quizzes for select using (
  exists (
    select 1
    from public.course_sections s
    join public.courses c on c.id = s.course_id
    where s.id = quizzes.section_id
      and (
        c.teacher_id = auth.uid()
        or public.is_admin()
        or (
          quizzes.is_active
          and c.status = 'published'
          and s.archived_at is null
          and public.has_course_access(c.id)
          and public.module_videos_completed(s.id)
        )
      )
  )
);

drop policy if exists questions_read on public.quiz_questions;
create policy questions_read on public.quiz_questions for select using (
  exists (
    select 1
    from public.quizzes q
    join public.course_sections s on s.id = q.section_id
    join public.courses c on c.id = s.course_id
    where q.id = quiz_questions.quiz_id
      and (
        c.teacher_id = auth.uid()
        or public.is_admin()
        or (
          q.is_active
          and c.status = 'published'
          and s.archived_at is null
          and public.has_course_access(c.id)
          and public.module_videos_completed(s.id)
        )
      )
  )
);

revoke all on function public.module_videos_completed(uuid) from public, anon;
revoke all on function public.recompute_course_progress(uuid, uuid) from public, anon, authenticated;
revoke all on function public.student_quiz_overview(uuid) from public, anon;
revoke all on function public.student_quiz_detail(uuid) from public, anon;
revoke all on function public.student_quiz_attempt_review(uuid) from public, anon;
revoke all on function public.submit_quiz(uuid, jsonb) from public, anon;
revoke all on function public.save_lesson_progress(uuid, integer) from public, anon;
revoke all on function public.issue_certificate(uuid, uuid) from public, anon;

grant execute on function public.module_videos_completed(uuid) to authenticated, service_role;
grant execute on function public.student_quiz_overview(uuid) to authenticated, service_role;
grant execute on function public.student_quiz_detail(uuid) to authenticated, service_role;
grant execute on function public.student_quiz_attempt_review(uuid) to authenticated, service_role;
grant execute on function public.submit_quiz(uuid, jsonb) to authenticated, service_role;
grant execute on function public.save_lesson_progress(uuid, integer) to authenticated, service_role;
grant execute on function public.issue_certificate(uuid, uuid) to authenticated, service_role;
