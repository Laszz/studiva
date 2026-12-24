-- T31 - langganan siswa: status/periode dari waktu server, riwayat, perpanjangan, pengingat
create unique index if not exists notifications_subscription_reminder_idx
  on public.notifications (user_id, type)
  where type like 'subscription_reminder_%';

create or replace function public.student_subscriptions()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_role public.user_role;
  v_active boolean;
  v_now timestamptz := now();
  v_items jsonb := '[]'::jsonb;
  v_plans jsonb := '[]'::jsonb;
  v_current jsonb;
  v_pending jsonb;
begin
  if v_uid is null then
    raise exception 'Akses ditolak';
  end if;

  select role, is_active into v_role, v_active
  from public.profiles
  where id = v_uid;

  if v_role is distinct from 'student' or not coalesce(v_active, false) then
    raise exception 'Akses ditolak';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', x.id,
      'status', x.effective_status,
      'started_at', x.started_at,
      'expires_at', x.expires_at,
      'created_at', x.created_at,
      'plan', jsonb_build_object(
        'id', x.plan_id,
        'name', x.plan_name,
        'duration_days', x.duration_days,
        'price', x.price
      ),
      'payment', (
        select jsonb_build_object(
          'id', p.id,
          'status', p.status,
          'amount', p.amount,
          'currency', p.currency,
          'created_at', p.created_at,
          'paid_at', p.paid_at
        )
        from public.payments p
        where p.subscription_id = x.id
        order by p.created_at desc, p.id desc
        limit 1
      )
    ) order by x.created_at desc, x.id desc
  ), '[]'::jsonb)
  into v_items
  from (
    select
      s.id,
      s.started_at,
      s.expires_at,
      s.created_at,
      case
        when s.status = 'active' and s.expires_at <= v_now then 'expired'
        else s.status::text
      end as effective_status,
      p.id as plan_id,
      p.name as plan_name,
      p.duration_days,
      p.price
    from public.subscriptions s
    join public.plans p on p.id = s.plan_id
    where s.user_id = v_uid
  ) x;

  select jsonb_build_object(
    'state', 'active',
    'id', (array_agg(s.id order by s.expires_at desc, s.created_at desc))[1],
    'started_at', min(s.started_at),
    'expires_at', max(s.expires_at),
    'plan_name', (array_agg(p.name order by s.expires_at desc, s.created_at desc))[1]
  )
  into v_current
  from public.subscriptions s
  join public.plans p on p.id = s.plan_id
  where s.user_id = v_uid
    and s.status = 'active'
    and s.expires_at > v_now
  having count(*) > 0;

  select jsonb_build_object(
    'state', 'pending',
    'id', s.id,
    'started_at', s.started_at,
    'expires_at', s.expires_at,
    'created_at', s.created_at,
    'plan_name', p.name
  )
  into v_pending
  from public.subscriptions s
  join public.plans p on p.id = s.plan_id
  where s.user_id = v_uid
    and s.status = 'pending'
  order by s.created_at desc, s.id desc
  limit 1;

  if v_current is null then
    if v_pending is not null then
      v_current := v_pending;
    else
      select jsonb_build_object(
        'state', 'expired',
        'id', s.id,
        'started_at', s.started_at,
        'expires_at', s.expires_at,
        'plan_name', p.name
      )
      into v_current
      from public.subscriptions s
      join public.plans p on p.id = s.plan_id
      where s.user_id = v_uid
        and s.status in ('active', 'expired')
      order by s.created_at desc, s.id desc
      limit 1;

      if v_current is null then
        v_current := jsonb_build_object('state', 'none');
      end if;
    end if;
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', p.id,
      'name', p.name,
      'description', p.description,
      'price', p.price,
      'duration_days', p.duration_days
    ) order by p.price, p.id
  ), '[]'::jsonb)
  into v_plans
  from public.plans p
  where p.is_active;

  return jsonb_build_object(
    'server_now', v_now,
    'current', v_current,
    'pending', v_pending,
    'items', v_items,
    'plans', v_plans
  );
end;
$$;

revoke all on function public.student_subscriptions() from public, anon;
grant execute on function public.student_subscriptions() to authenticated, service_role;

create or replace function public.process_subscription_reminders()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_now timestamptz := now();
  v_created integer := 0;
  v_checked integer := 0;
begin
  with active_runs as (
    select distinct on (s.user_id)
      s.user_id,
      s.id,
      s.expires_at,
      p.name as plan_name
    from public.subscriptions s
    join public.profiles pr
      on pr.id = s.user_id
      and pr.role = 'student'
      and pr.is_active
    join public.plans p on p.id = s.plan_id
    where s.status = 'active'
      and s.expires_at > v_now
    order by s.user_id, s.expires_at desc, s.created_at desc, s.id desc
  )
  insert into public.notifications (user_id, type, title, message)
  select
    r.user_id,
    'subscription_reminder_' ||
      case when r.expires_at <= v_now + interval '1 day' then '1d' else '7d' end ||
      ':' || r.id::text,
    case
      when r.expires_at <= v_now + interval '1 day' then 'Langganan berakhir dalam 1 hari'
      else 'Langganan segera berakhir'
    end,
    'Langganan ' || coalesce(r.plan_name, 'kamu') || ' berlaku sampai ' ||
      to_char(r.expires_at at time zone 'Asia/Jakarta', 'DD-MM-YYYY HH24:MI') || ' WIB. ' ||
      'Perpanjang manual agar akses kursus langganan tetap terbuka. Progres belajarmu tetap tersimpan.'
  from active_runs r
  where r.expires_at <= v_now + interval '7 days'
  on conflict do nothing;

  get diagnostics v_created = row_count;

  select count(distinct s.user_id) into v_checked
  from public.subscriptions s
  join public.profiles pr
    on pr.id = s.user_id
    and pr.role = 'student'
    and pr.is_active
  where s.status = 'active'
    and s.expires_at > v_now;

  return jsonb_build_object(
    'created', v_created,
    'active_users', v_checked,
    'checked_at', v_now
  );
end;
$$;

revoke all on function public.process_subscription_reminders() from public, anon, authenticated;
grant execute on function public.process_subscription_reminders() to service_role;

create extension if not exists pg_cron with schema pg_catalog;

do $do$
begin
  perform cron.unschedule(jobid)
  from cron.job
  where jobname = 'subscription-reminders';

  perform cron.schedule(
    'subscription-reminders',
    '0 1 * * *',
    $cron$select public.process_subscription_reminders();$cron$
  );
end
$do$;
