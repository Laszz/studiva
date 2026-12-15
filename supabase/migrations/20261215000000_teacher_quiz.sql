create or replace function public.teacher_quiz_detail(p_section_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare
  v_quiz public.quizzes;
  v_questions jsonb;
begin
  if not exists (
    select 1 from public.course_sections s
    join public.courses c on c.id = s.course_id
    where s.id = p_section_id and (c.teacher_id = auth.uid() or public.is_admin())
  ) then
    raise exception 'Modul tidak ditemukan';
  end if;

  select * into v_quiz from public.quizzes where section_id = p_section_id;
  if v_quiz.id is null then
    return jsonb_build_object('quiz', null);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', qq.id,
    'question_text', qq.question_text,
    'options', qq.options,
    'order_index', qq.order_index,
    'correct_option_key', k.correct_option_key,
    'explanation', k.explanation
  ) order by qq.order_index, qq.created_at), '[]'::jsonb)
  into v_questions
  from public.quiz_questions qq
  left join public.quiz_answer_keys k on k.question_id = qq.id
  where qq.quiz_id = v_quiz.id;

  return jsonb_build_object(
    'quiz', jsonb_build_object(
      'id', v_quiz.id,
      'section_id', v_quiz.section_id,
      'title', v_quiz.title,
      'passing_score', v_quiz.passing_score,
      'is_active', v_quiz.is_active
    ),
    'questions', v_questions
  );
end;
$$;

create or replace function public.save_quiz(
  p_section_id uuid,
  p_title text,
  p_passing_score integer,
  p_is_active boolean
) returns uuid language plpgsql security definer set search_path = public, auth as $$
declare
  v_quiz_id uuid;
begin
  if not exists (
    select 1 from public.course_sections s
    join public.courses c on c.id = s.course_id
    where s.id = p_section_id and (c.teacher_id = auth.uid() or public.is_admin())
  ) then
    raise exception 'Modul tidak ditemukan';
  end if;

  if coalesce(trim(p_title), '') = '' then
    raise exception 'Judul kuis wajib diisi';
  end if;
  if p_passing_score is null or p_passing_score < 0 or p_passing_score > 100 then
    raise exception 'Skor kelulusan harus 0-100';
  end if;

  select id into v_quiz_id from public.quizzes where section_id = p_section_id;

  if p_is_active and (
    v_quiz_id is null
    or not exists (select 1 from public.quiz_questions where quiz_id = v_quiz_id)
  ) then
    raise exception 'Tambahkan minimal satu soal sebelum mengaktifkan kuis';
  end if;

  insert into public.quizzes (section_id, title, passing_score, is_active)
  values (p_section_id, trim(p_title), p_passing_score, p_is_active)
  on conflict (section_id) do update
    set title = excluded.title,
        passing_score = excluded.passing_score,
        is_active = excluded.is_active,
        updated_at = now()
  returning id into v_quiz_id;

  return v_quiz_id;
end;
$$;

create or replace function public.save_quiz_question(
  p_quiz_id uuid,
  p_question_id uuid,
  p_question_text text,
  p_options jsonb,
  p_correct_key text,
  p_explanation text,
  p_order_index integer default null
) returns uuid language plpgsql security definer set search_path = public, auth as $$
declare
  v_question_id uuid;
  v_count int;
  v_distinct int;
begin
  if not exists (
    select 1 from public.quizzes q
    join public.course_sections s on s.id = q.section_id
    join public.courses c on c.id = s.course_id
    where q.id = p_quiz_id and (c.teacher_id = auth.uid() or public.is_admin())
  ) then
    raise exception 'Kuis tidak ditemukan';
  end if;

  if coalesce(trim(p_question_text), '') = '' then
    raise exception 'Teks soal wajib diisi';
  end if;

  select count(*), count(distinct o->>'key')
  into v_count, v_distinct
  from jsonb_array_elements(coalesce(p_options, '[]'::jsonb)) o
  where coalesce(trim(o->>'text'), '') <> '';

  if v_count < 2 then
    raise exception 'Isi minimal dua pilihan jawaban';
  end if;
  if v_distinct <> v_count then
    raise exception 'Kode pilihan jawaban harus unik';
  end if;
  if not exists (
    select 1 from jsonb_array_elements(coalesce(p_options, '[]'::jsonb)) o
    where o->>'key' = p_correct_key and coalesce(trim(o->>'text'), '') <> ''
  ) then
    raise exception 'Pilih salah satu jawaban benar';
  end if;

  if p_question_id is null then
    insert into public.quiz_questions (quiz_id, question_text, options, order_index)
    values (
      p_quiz_id,
      trim(p_question_text),
      p_options,
      coalesce(p_order_index, (select coalesce(max(order_index), 0) + 1 from public.quiz_questions where quiz_id = p_quiz_id))
    )
    returning id into v_question_id;
  else
    update public.quiz_questions
    set question_text = trim(p_question_text),
        options = p_options,
        order_index = coalesce(p_order_index, order_index)
    where id = p_question_id and quiz_id = p_quiz_id
    returning id into v_question_id;

    if v_question_id is null then
      raise exception 'Soal tidak ditemukan';
    end if;
  end if;

  insert into public.quiz_answer_keys (question_id, correct_option_key, explanation)
  values (v_question_id, p_correct_key, nullif(trim(p_explanation), ''))
  on conflict (question_id) do update
    set correct_option_key = excluded.correct_option_key,
        explanation = excluded.explanation;

  return v_question_id;
end;
$$;

create or replace function public.delete_quiz_question(p_question_id uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not exists (
    select 1 from public.quiz_questions qq
    join public.quizzes q on q.id = qq.quiz_id
    join public.course_sections s on s.id = q.section_id
    join public.courses c on c.id = s.course_id
    where qq.id = p_question_id and (c.teacher_id = auth.uid() or public.is_admin())
  ) then
    raise exception 'Soal tidak ditemukan';
  end if;

  delete from public.quiz_questions where id = p_question_id;
end;
$$;

revoke all on function public.teacher_quiz_detail(uuid) from public, anon;
revoke all on function public.save_quiz(uuid, text, integer, boolean) from public, anon;
revoke all on function public.save_quiz_question(uuid, uuid, text, jsonb, text, text, integer) from public, anon;
revoke all on function public.delete_quiz_question(uuid) from public, anon;

grant execute on function public.teacher_quiz_detail(uuid) to authenticated;
grant execute on function public.save_quiz(uuid, text, integer, boolean) to authenticated;
grant execute on function public.save_quiz_question(uuid, uuid, text, jsonb, text, text, integer) to authenticated;
grant execute on function public.delete_quiz_question(uuid) to authenticated;
