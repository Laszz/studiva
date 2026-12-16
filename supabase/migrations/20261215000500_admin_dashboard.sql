create or replace function public.admin_dashboard_summary()
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then raise exception 'Akses ditolak'; end if;

  select jsonb_build_object(
    'users_total', (select count(*) from public.profiles),
    'students_total', (select count(*) from public.profiles where role = 'student'),
    'teachers_total', (select count(*) from public.profiles where role = 'teacher'),
    'courses_total', (select count(*) from public.courses),
    'draft_courses', (select count(*) from public.courses where status = 'draft'),
    'pending_review', (select count(*) from public.courses where status = 'pending_review'),
    'changes_requested', (select count(*) from public.courses where status = 'changes_requested'),
    'published_courses', (select count(*) from public.courses where status = 'published'),
    'rejected_courses', (select count(*) from public.courses where status = 'rejected'),
    'inactive_courses', (select count(*) from public.courses where status = 'inactive'),
    'orders_total', (select count(*) from public.orders),
    'orders_pending', (select count(*) from public.orders where status = 'pending'),
    'orders_paid', (select count(*) from public.orders where status = 'paid'),
    'orders_failed', (select count(*) from public.orders where status = 'failed'),
    'orders_expired', (select count(*) from public.orders where status = 'expired')
  ) into v_result;

  return v_result;
end;
$$;

create or replace function public.submit_course_for_review(p_course_id uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
declare
  v_teacher uuid;
  v_title text;
begin
  update public.courses
  set status = 'pending_review'
  where id = p_course_id
    and teacher_id = auth.uid()
    and status in ('draft', 'changes_requested', 'rejected')
  returning teacher_id, title into v_teacher, v_title;

  if v_teacher is null then
    if not exists (
      select 1 from public.courses where id = p_course_id and teacher_id = auth.uid()
    ) then
      raise exception 'Akses ditolak';
    end if;
    return;
  end if;

  insert into public.notifications (user_id, course_id, type, title, message)
  values (v_teacher, p_course_id, 'course_submitted', 'Kursus diajukan untuk review',
    v_title || ' masuk antrean review Admin.');

  insert into public.notifications (user_id, course_id, type, title, message)
  select id, p_course_id, 'admin_course_submitted', 'Pengajuan kursus baru',
    v_title || ' menunggu review.'
  from public.profiles where role = 'admin';
end;
$$;
