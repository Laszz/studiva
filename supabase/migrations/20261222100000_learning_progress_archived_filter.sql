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

  select count(*) into v_total
  from public.lessons l
  join public.course_sections s on s.id = l.section_id
  where s.course_id = v_course and s.archived_at is null and l.archived_at is null;

  select count(*) into v_completed
  from public.lesson_progress lp
  join public.lessons l on l.id = lp.lesson_id
  join public.course_sections s on s.id = l.section_id
  where s.course_id = v_course and s.archived_at is null and l.archived_at is null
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
