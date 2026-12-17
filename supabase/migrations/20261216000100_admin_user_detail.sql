create or replace function public.admin_user_detail(p_user_id uuid)
returns table (
  id uuid,
  full_name text,
  email text,
  role text,
  is_active boolean,
  created_at timestamptz,
  courses_total bigint,
  courses_published bigint,
  students_total bigint,
  enrollments_total bigint,
  orders_total bigint,
  orders_paid bigint,
  certificates_total bigint
)
language plpgsql
security definer
set search_path to 'public', 'auth'
as $$
begin
  if not public.is_admin() then raise exception 'Akses ditolak'; end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = p_user_id and p.role <> 'admin'
  ) then
    raise exception 'Pengguna tidak ditemukan';
  end if;

  return query
  select
    p.id,
    p.full_name,
    u.email::text,
    p.role::text,
    p.is_active,
    p.created_at,
    (select count(*) from public.courses c where c.teacher_id = p.id) as courses_total,
    (select count(*) from public.courses c where c.teacher_id = p.id and c.status = 'published') as courses_published,
    (select count(distinct e.user_id)
       from public.enrollments e
       join public.courses c on c.id = e.course_id
      where c.teacher_id = p.id and e.revoked_at is null) as students_total,
    (select count(*) from public.enrollments e
      where e.user_id = p.id and e.revoked_at is null) as enrollments_total,
    (select count(*) from public.orders o where o.user_id = p.id) as orders_total,
    (select count(*) from public.orders o where o.user_id = p.id and o.status = 'paid') as orders_paid,
    (select count(*) from public.certificates cert
      where cert.user_id = p.id and cert.revoked_at is null) as certificates_total
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.id = p_user_id;
end;
$$;

revoke execute on function public.admin_user_detail(uuid) from anon;
grant execute on function public.admin_user_detail(uuid) to authenticated;
