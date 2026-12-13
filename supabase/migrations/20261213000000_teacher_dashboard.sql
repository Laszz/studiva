-- T05 — RPC agregat dashboard Guru (tanpa identitas Siswa)

create or replace function public.teacher_dashboard_summary()
returns table (
  total_courses bigint,
  published_courses bigint,
  draft_courses bigint,
  pending_review bigint,
  changes_requested bigint,
  rejected_courses bigint,
  inactive_courses bigint,
  total_students bigint,
  estimated_revenue bigint
)
language sql
stable
security definer
set search_path = public, auth
as $$
  with own_courses as (
    select id, status, price from public.courses where teacher_id = auth.uid()
  )
  select
    (select count(*) from own_courses),
    (select count(*) from own_courses where status = 'published'),
    (select count(*) from own_courses where status = 'draft'),
    (select count(*) from own_courses where status = 'pending_review'),
    (select count(*) from own_courses where status = 'changes_requested'),
    (select count(*) from own_courses where status = 'rejected'),
    (select count(*) from own_courses where status = 'inactive'),
    (
      select count(distinct e.user_id)
      from public.enrollments e
      join own_courses c on c.id = e.course_id
      where e.revoked_at is null
    ),
    (
      select coalesce(sum(o.amount), 0)
      from public.orders o
      join own_courses c on c.id = o.course_id
      where o.status = 'paid'
    );
$$;

revoke all on function public.teacher_dashboard_summary() from public, anon;
grant execute on function public.teacher_dashboard_summary() to authenticated;
