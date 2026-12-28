-- T39 — RPC laporan agregat Admin (tanpa data pribadi).
create or replace function public.admin_reports_summary(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_start timestamptz;
  v_end timestamptz;
  v_orders_count bigint;
  v_orders_amount bigint;
  v_subscriptions_count bigint;
  v_subscriptions_amount bigint;
  v_refunds_count bigint;
  v_refunds_amount bigint;
  v_refunds_pending_count bigint;
  v_refunds_pending_amount bigint;
  v_refunds_completed_count bigint;
  v_refunds_completed_amount bigint;
  v_new_users bigint;
  v_new_enrollments bigint;
  v_revoked_enrollments bigint;
  v_active_users bigint;
  v_lessons_completed bigint;
  v_quiz_attempts bigint;
  v_reviews_created bigint;
  v_certificates_issued bigint;
begin
  if not public.is_admin() then
    raise exception 'Akses ditolak';
  end if;
  if p_from is null or p_to is null then
    raise exception 'Rentang tanggal wajib diisi';
  end if;
  if p_from > p_to then
    raise exception 'Tanggal mulai tidak boleh melebihi tanggal selesai';
  end if;

  v_start := p_from::timestamp at time zone 'Asia/Jakarta';
  v_end := (p_to + 1)::timestamp at time zone 'Asia/Jakarta';

  select count(*), coalesce(sum(amount), 0)
  into v_orders_count, v_orders_amount
  from public.orders
  where paid_at is not null
    and paid_at >= v_start
    and paid_at < v_end;

  select count(*), coalesce(sum(amount), 0)
  into v_subscriptions_count, v_subscriptions_amount
  from public.payments
  where subscription_id is not null
    and paid_at is not null
    and paid_at >= v_start
    and paid_at < v_end;

  select
    count(*),
    coalesce(sum(amount), 0),
    count(*) filter (where status = 'refund_pending'),
    coalesce(sum(amount) filter (where status = 'refund_pending'), 0),
    count(*) filter (where status = 'refunded'),
    coalesce(sum(amount) filter (where status = 'refunded'), 0)
  into
    v_refunds_count,
    v_refunds_amount,
    v_refunds_pending_count,
    v_refunds_pending_amount,
    v_refunds_completed_count,
    v_refunds_completed_amount
  from public.refunds
  where refund_date between p_from and p_to;

  select count(*)
  into v_new_users
  from public.profiles
  where created_at >= v_start and created_at < v_end;

  select count(*)
  into v_new_enrollments
  from public.enrollments
  where created_at >= v_start and created_at < v_end;

  select count(*)
  into v_revoked_enrollments
  from public.enrollments
  where revoked_at >= v_start and revoked_at < v_end;

  select count(distinct activity.user_id)
  into v_active_users
  from (
    select user_id from public.enrollments
    where created_at >= v_start and created_at < v_end
    union
    select user_id from public.lesson_progress
    where updated_at >= v_start and updated_at < v_end
    union
    select user_id from public.quiz_attempts
    where submitted_at >= v_start and submitted_at < v_end
  ) activity;

  select count(*)
  into v_lessons_completed
  from public.lesson_progress
  where completed_at >= v_start and completed_at < v_end;

  select count(*)
  into v_quiz_attempts
  from public.quiz_attempts
  where submitted_at >= v_start and submitted_at < v_end;

  select count(*)
  into v_reviews_created
  from public.reviews
  where created_at >= v_start and created_at < v_end;

  select count(*)
  into v_certificates_issued
  from public.certificates
  where issued_at >= v_start and issued_at < v_end;

  return jsonb_build_object(
    'range', jsonb_build_object('from', p_from, 'to', p_to),
    'revenue', jsonb_build_object(
      'orders_paid_count', v_orders_count,
      'orders_paid_amount', v_orders_amount,
      'subscriptions_paid_count', v_subscriptions_count,
      'subscriptions_paid_amount', v_subscriptions_amount,
      'gross_amount', v_orders_amount + v_subscriptions_amount,
      'refunds_count', v_refunds_count,
      'refunds_amount', v_refunds_amount,
      'refunds_pending_count', v_refunds_pending_count,
      'refunds_pending_amount', v_refunds_pending_amount,
      'refunds_completed_count', v_refunds_completed_count,
      'refunds_completed_amount', v_refunds_completed_amount,
      'estimated_net_amount', v_orders_amount + v_subscriptions_amount - v_refunds_amount
    ),
    'activity', jsonb_build_object(
      'new_users', v_new_users,
      'new_enrollments', v_new_enrollments,
      'revoked_enrollments', v_revoked_enrollments,
      'active_users', v_active_users,
      'lessons_completed', v_lessons_completed,
      'quiz_attempts', v_quiz_attempts,
      'reviews_created', v_reviews_created,
      'certificates_issued', v_certificates_issued
    )
  );
end;
$$;

revoke all on function public.admin_reports_summary(date, date) from public, anon;
grant execute on function public.admin_reports_summary(date, date) to authenticated;

notify pgrst, 'reload schema';
