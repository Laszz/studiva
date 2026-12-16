create or replace function public.admin_set_course_inactive(
  p_course_id uuid,
  p_reason text
) returns void language plpgsql security definer set search_path = public, auth as $$
declare
  v_teacher uuid;
  v_title text;
begin
  if not public.is_admin() then raise exception 'Akses ditolak'; end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'Alasan wajib diisi';
  end if;

  update public.courses
  set status = 'inactive'
  where id = p_course_id and status = 'published'
  returning teacher_id, title into v_teacher, v_title;

  if v_teacher is null then
    raise exception 'Kursus terbit tidak ditemukan';
  end if;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'course_deactivated', 'course', p_course_id,
    jsonb_build_object('reason', p_reason));

  insert into public.notifications (user_id, type, title, message)
  values (v_teacher, 'course_inactive', 'Kursus dinonaktifkan',
    v_title || ' dinonaktifkan Admin. Alasan: ' || p_reason);
end;
$$;
