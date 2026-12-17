create or replace function public.admin_set_course_inactive(
  p_course_id uuid,
  p_reason text
) returns void
language plpgsql
security definer
set search_path to 'public', 'auth'
as $$
declare
  v_teacher uuid;
  v_title text;
  v_reason text;
begin
  if not public.is_admin() then raise exception 'Akses ditolak'; end if;
  v_reason := nullif(btrim(coalesce(p_reason, '')), '');
  if v_reason is null then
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
    jsonb_build_object('reason', v_reason));

  insert into public.notifications (user_id, course_id, type, title, message)
  values (v_teacher, p_course_id, 'course_inactive', 'Kursus dinonaktifkan',
    v_title || ' dinonaktifkan Admin. Alasan: ' || v_reason);
end;
$$;

revoke execute on function public.admin_set_course_inactive(uuid, text) from public, anon;
grant execute on function public.admin_set_course_inactive(uuid, text) to authenticated;
