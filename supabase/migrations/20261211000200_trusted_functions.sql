-- Studiva — fungsi tepercaya (SECURITY DEFINER) + penegakan is_active server-side.

-- ============================================================
-- Helper
-- ============================================================
create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = public, auth as $$
  select coalesce((select is_active from public.profiles where id = auth.uid()), false);
$$;

-- ============================================================
-- Guard trigger: pakai current_user (bukan auth.role) supaya
-- pemanggilan via SECURITY DEFINER (owner) tidak ikut diblokir.
-- ============================================================
create or replace function public.guard_profile_sensitive()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated'
     and (new.role is distinct from old.role or new.is_active is distinct from old.is_active) then
    raise exception 'Kolom role/is_active hanya dapat diubah lewat fungsi administratif';
  end if;
  return new;
end;
$$;

create or replace function public.guard_course_status()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated'
     and new.status is distinct from old.status
     and new.status in ('published', 'rejected', 'changes_requested', 'inactive')
     and not public.is_admin() then
    raise exception 'Hanya Admin yang dapat mengubah status kursus ini';
  end if;
  return new;
end;
$$;

-- ============================================================
-- Fungsi tepercaya
-- ============================================================
create or replace function public.admin_set_user_role(p_user_id uuid, p_role public.user_role)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Akses ditolak'; end if;
  update public.profiles set role = p_role where id = p_user_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'set_role', 'profile', p_user_id, jsonb_build_object('role', p_role));
end;
$$;

create or replace function public.admin_set_active(p_user_id uuid, p_active boolean)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Akses ditolak'; end if;
  update public.profiles set is_active = p_active where id = p_user_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'set_active', 'profile', p_user_id, jsonb_build_object('is_active', p_active));
end;
$$;

create or replace function public.submit_course_for_review(p_course_id uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not exists (
    select 1 from public.courses where id = p_course_id and teacher_id = auth.uid()
  ) then
    raise exception 'Akses ditolak';
  end if;
  update public.courses
  set status = 'pending_review'
  where id = p_course_id and status in ('draft', 'changes_requested');
end;
$$;

create or replace function public.review_course(
  p_course_id uuid,
  p_decision public.moderation_decision,
  p_notes text
)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Akses ditolak'; end if;
  update public.courses
  set status = case p_decision
                 when 'approved' then 'published'::public.course_status
                 when 'rejected' then 'rejected'::public.course_status
                 else 'changes_requested'::public.course_status
               end,
      published_at = case when p_decision = 'approved' then now() else published_at end
  where id = p_course_id;
  insert into public.course_moderation_logs (course_id, reviewer_id, decision, notes)
  values (p_course_id, auth.uid(), p_decision, p_notes);
end;
$$;

create or replace function public.save_lesson_progress(p_lesson_id uuid, p_watched_seconds integer)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare
  v_duration int;
  v_course uuid;
  v_done boolean;
  v_total int;
  v_completed int;
  v_percent int;
begin
  select l.duration_seconds, c.id into v_duration, v_course
  from public.lessons l
  join public.course_sections s on s.id = l.section_id
  join public.courses c on c.id = s.course_id
  where l.id = p_lesson_id;

  if v_course is null then raise exception 'Pelajaran tidak ditemukan'; end if;
  if not public.has_course_access(v_course) then raise exception 'Tidak punya akses kursus'; end if;

  v_done := p_watched_seconds >= ceil(0.9 * greatest(v_duration, 0));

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

  select count(*) into v_total
  from public.lessons l
  join public.course_sections s on s.id = l.section_id
  where s.course_id = v_course and l.archived_at is null;

  select count(*) into v_completed
  from public.lesson_progress lp
  join public.lessons l on l.id = lp.lesson_id
  join public.course_sections s on s.id = l.section_id
  where s.course_id = v_course and l.archived_at is null
    and lp.user_id = auth.uid() and lp.is_completed;

  v_percent := case when v_total = 0 then 0 else round(v_completed * 100.0 / v_total)::int end;

  insert into public.course_progress (user_id, course_id, progress_percent, completed_at, updated_at)
  values (auth.uid(), v_course, v_percent, case when v_percent = 100 then now() else null end, now())
  on conflict (user_id, course_id) do update
    set progress_percent = excluded.progress_percent,
        completed_at = case
          when excluded.progress_percent = 100 then coalesce(course_progress.completed_at, now())
          else course_progress.completed_at
        end,
        updated_at = now();

  return jsonb_build_object('progress_percent', v_percent, 'lesson_completed', v_done);
end;
$$;

create or replace function public.submit_quiz(p_quiz_id uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare
  v_total int;
  v_correct int;
  v_passing int;
  v_score int;
  v_attempt uuid;
begin
  if not exists (
    select 1 from public.quizzes q
    join public.course_sections s on s.id = q.section_id
    join public.courses c on c.id = s.course_id
    where q.id = p_quiz_id and public.has_course_access(c.id)
  ) then
    raise exception 'Tidak punya akses kuis';
  end if;

  if exists (
    select 1 from public.quizzes q
    join public.course_sections s on s.id = q.section_id
    join public.lessons l on l.section_id = s.id
    left join public.lesson_progress lp on lp.lesson_id = l.id and lp.user_id = auth.uid()
    where q.id = p_quiz_id and l.archived_at is null and coalesce(lp.is_completed, false) = false
  ) then
    raise exception 'Selesaikan semua video modul terlebih dahulu';
  end if;

  select count(*) into v_total from public.quiz_questions where quiz_id = p_quiz_id;
  select count(*) into v_correct
  from public.quiz_questions qq
  join public.quiz_answer_keys k on k.question_id = qq.id
  where qq.quiz_id = p_quiz_id
    and (p_answers ->> (qq.id::text)) = k.correct_option_key;

  select passing_score into v_passing from public.quizzes where id = p_quiz_id;
  v_score := case when coalesce(v_total, 0) = 0 then 0 else round(v_correct * 100.0 / v_total)::int end;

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

  return jsonb_build_object('score', v_score, 'passed', v_score >= v_passing, 'attempt_id', v_attempt);
end;
$$;

create or replace function public.grant_course_access(
  p_user_id uuid,
  p_course_id uuid,
  p_source public.access_source,
  p_order_id uuid default null,
  p_subscription_id uuid default null
)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not (public.is_admin() or auth.role() = 'service_role') then
    raise exception 'Akses ditolak';
  end if;
  insert into public.enrollments (user_id, course_id, access_source, order_id, subscription_id)
  values (p_user_id, p_course_id, p_source, p_order_id, p_subscription_id)
  on conflict (user_id, course_id) do update
    set access_source = excluded.access_source,
        order_id = excluded.order_id,
        subscription_id = excluded.subscription_id,
        revoked_at = null;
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
  if not exists (
    select 1 from public.course_progress
    where user_id = p_user_id and course_id = p_course_id
      and coalesce(progress_percent, 0) = 100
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

grant execute on function public.is_active_user() to authenticated, service_role;
grant execute on function public.admin_set_user_role(uuid, public.user_role) to authenticated, service_role;
grant execute on function public.admin_set_active(uuid, boolean) to authenticated, service_role;
grant execute on function public.submit_course_for_review(uuid) to authenticated, service_role;
grant execute on function public.review_course(uuid, public.moderation_decision, text) to authenticated, service_role;
grant execute on function public.save_lesson_progress(uuid, integer) to authenticated, service_role;
grant execute on function public.submit_quiz(uuid, jsonb) to authenticated, service_role;
grant execute on function public.grant_course_access(uuid, uuid, public.access_source, uuid, uuid) to authenticated, service_role;
grant execute on function public.issue_certificate(uuid, uuid) to authenticated, service_role;

-- ============================================================
-- is_active server-side: policy RESTRICTIVE untuk authenticated
-- ============================================================
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'teacher_profiles', 'categories', 'courses', 'course_sections',
    'lessons', 'quizzes', 'quiz_questions', 'quiz_answer_keys', 'plans', 'orders',
    'subscriptions', 'payments', 'payment_events', 'quiz_attempts',
    'quiz_attempt_answers', 'lesson_progress', 'course_progress', 'enrollments',
    'certificates', 'reviews', 'notifications', 'audit_logs', 'course_moderation_logs'
  ]
  loop
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated using (public.is_active_user()) with check (public.is_active_user());',
      'active_only_' || t, t
    );
  end loop;
end;
$$;
