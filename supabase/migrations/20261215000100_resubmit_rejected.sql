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
  where id = p_course_id and status in ('draft', 'changes_requested', 'rejected');
end;
$$;
