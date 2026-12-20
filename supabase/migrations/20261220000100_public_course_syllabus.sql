-- T23 — silabus publik kursus terbit tanpa membuka isi pelajaran non-pratinjau.
create or replace function public.course_public_syllabus(p_course_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'sections',
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', s.id,
            'title', s.title,
            'description', s.description,
            'order_index', s.order_index,
            'lessons',
            coalesce(
              (
                select jsonb_agg(
                  jsonb_build_object(
                    'id', l.id,
                    'title', l.title,
                    'duration_seconds', l.duration_seconds,
                    'order_index', l.order_index,
                    'is_preview', l.is_preview
                  )
                  order by l.order_index, l.created_at
                )
                from public.lessons l
                where l.section_id = s.id
                  and l.archived_at is null
              ),
              '[]'::jsonb
            )
          )
          order by s.order_index, s.created_at
        )
        from public.course_sections s
        where s.course_id = c.id
          and s.archived_at is null
      ),
      '[]'::jsonb
    )
  )
  from public.courses c
  where c.id = p_course_id
    and c.status = 'published';
$$;

grant execute on function public.course_public_syllabus(uuid)
  to anon, authenticated, service_role;
