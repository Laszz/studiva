create or replace function public.course_lesson_progress_counts(p_course_id uuid)
returns table (lesson_id uuid, learners bigint)
language sql
stable
security definer
set search_path = public
as $$
  select lp.lesson_id, count(*) as learners
  from public.lesson_progress lp
  join public.lessons l on l.id = lp.lesson_id
  join public.course_sections s on s.id = l.section_id
  join public.courses c on c.id = s.course_id
  where c.id = p_course_id
    and c.teacher_id = auth.uid()
  group by lp.lesson_id;
$$;

revoke all on function public.course_lesson_progress_counts(uuid) from public;
grant execute on function public.course_lesson_progress_counts(uuid) to authenticated;
