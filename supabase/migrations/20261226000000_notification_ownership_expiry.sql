-- T34 — notifikasi hanya milik penerima + peristiwa langganan kedaluwarsa.
drop policy if exists notifications_read on public.notifications;
create policy notifications_read on public.notifications for select to authenticated
  using (user_id = auth.uid());

create or replace function public.process_subscription_expiry()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_now timestamptz := now();
  v_expired integer := 0;
begin
  with expired as (
    update public.subscriptions s
    set status = 'expired'::public.subscription_status
    where s.status = 'active'
      and s.expires_at <= v_now
    returning s.id, s.user_id, s.plan_id, s.expires_at
  ),
  notified as (
    insert into public.notifications (user_id, type, title, message)
    select
      e.user_id,
      'subscription_expired:' || e.id::text,
      'Langganan berakhir',
      'Langganan ' || coalesce(p.name, 'kamu') || ' telah berakhir pada ' ||
        to_char(e.expires_at at time zone 'Asia/Jakarta', 'DD-MM-YYYY HH24:MI') ||
        ' WIB. Akses kursus langganan ditutup; progres belajarmu tetap tersimpan.'
    from expired e
    left join public.plans p on p.id = e.plan_id
    returning 1
  )
  select count(*) into v_expired from notified;

  return jsonb_build_object(
    'expired', v_expired,
    'checked_at', v_now
  );
end;
$$;

revoke all on function public.process_subscription_expiry() from public, anon, authenticated;
grant execute on function public.process_subscription_expiry() to service_role;

do $do$
begin
  perform cron.unschedule(jobid)
  from cron.job
  where jobname = 'subscription-expiry';

  perform cron.schedule(
    'subscription-expiry',
    '*/15 * * * *',
    $cron$select public.process_subscription_expiry();$cron$
  );
end
$do$;
