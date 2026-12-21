-- T24 — langganan pending, aktivasi via notifikasi Midtrans, dan idempotensi.
alter table public.subscriptions
  alter column status set default 'pending'::public.subscription_status;

create or replace function public.process_midtrans_notification(
  p_event_key text,
  p_payload_reference text,
  p_external_id text,
  p_provider_status text,
  p_payment_status public.payment_status,
  p_amount integer,
  p_currency text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_event_id uuid;
  v_payment public.payments%rowtype;
  v_order public.orders%rowtype;
  v_subscription public.subscriptions%rowtype;
  v_course_title text;
  v_plan_name text;
  v_access_granted boolean := false;
  v_order_was_paid boolean;
  v_subscription_activated boolean := false;
  v_duration interval;
  v_started_at timestamptz;
  v_existing_expiry timestamptz;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Akses ditolak';
  end if;

  insert into public.payment_events
    (provider, event_key, external_id, payload_reference, processing_status)
  values
    ('midtrans', p_event_key, p_external_id, p_payload_reference, 'received')
  on conflict (provider, event_key) do nothing
  returning id into v_event_id;

  if v_event_id is null then
    return jsonb_build_object('duplicate', true);
  end if;

  select * into v_payment
  from public.payments
  where provider = 'midtrans' and external_id = p_external_id
  for update;

  if v_payment.id is null then
    raise exception 'Pembayaran tidak ditemukan';
  end if;
  if p_payment_status is null then
    raise exception 'Status pembayaran tidak didukung';
  end if;
  if p_currency is distinct from v_payment.currency then
    raise exception 'Mata uang tidak cocok';
  end if;
  if p_amount is distinct from v_payment.amount then
    raise exception 'Nominal tidak cocok';
  end if;

  if v_payment.order_id is not null then
    select * into v_order
    from public.orders
    where id = v_payment.order_id
    for update;

    if v_order.id is null then
      raise exception 'Order tidak ditemukan';
    end if;
    if v_order.user_id <> v_payment.user_id then
      raise exception 'Data pembayaran tidak konsisten';
    end if;
    if v_order.currency <> p_currency or v_order.amount <> p_amount then
      raise exception 'Nominal tidak cocok';
    end if;

    if v_payment.status = 'paid' then
      update public.payment_events
      set processing_status = 'processed', processed_at = now()
      where id = v_event_id;

      return jsonb_build_object(
        'duplicate', false,
        'already_paid', true,
        'order_id', v_order.id,
        'payment_id', v_payment.id
      );
    end if;

    v_order_was_paid := v_order.status = 'paid';

    if p_payment_status = 'paid' then
      update public.payments
      set status = 'paid',
          provider_status = p_provider_status,
          paid_at = coalesce(paid_at, now()),
          raw_notification_reference = p_event_key,
          updated_at = now()
      where id = v_payment.id;

      if not v_order_was_paid then
        update public.orders
        set status = 'paid',
            paid_at = coalesce(paid_at, now()),
            updated_at = now()
        where id = v_order.id;

        insert into public.enrollments
          (user_id, course_id, access_source, order_id, subscription_id)
        values
          (v_order.user_id, v_order.course_id, 'lifetime', v_order.id, null)
        on conflict (user_id, course_id) do update
          set access_source = 'lifetime',
              order_id = excluded.order_id,
              subscription_id = null,
              revoked_at = null;

        select title into v_course_title
        from public.courses
        where id = v_order.course_id;

        insert into public.notifications
          (user_id, course_id, type, title, message)
        values
          (v_order.user_id, v_order.course_id, 'payment_paid',
           'Pembayaran berhasil',
           'Pembayaran kursus ' || coalesce(v_course_title, '') ||
           ' berhasil. Akses kursus sudah aktif.');

        v_access_granted := true;
      end if;
    elsif p_payment_status = 'pending' then
      update public.payments
      set status = 'pending',
          provider_status = p_provider_status,
          raw_notification_reference = p_event_key,
          updated_at = now()
      where id = v_payment.id and status <> 'paid';
    elsif p_payment_status in ('failed', 'expired') then
      update public.payments
      set status = p_payment_status,
          provider_status = p_provider_status,
          raw_notification_reference = p_event_key,
          updated_at = now()
      where id = v_payment.id and status <> 'paid';

      if v_order.status = 'pending' then
        if not exists (
          select 1 from public.payments p
          where p.order_id = v_order.id
            and p.id <> v_payment.id
            and p.status = 'pending'
        ) then
          update public.orders
          set status = case when p_payment_status = 'expired'
                            then 'expired'::public.order_status
                            else 'failed'::public.order_status
                       end,
              updated_at = now()
          where id = v_order.id;

          select title into v_course_title
          from public.courses
          where id = v_order.course_id;

          if p_payment_status = 'expired' then
            insert into public.notifications
              (user_id, course_id, type, title, message)
            values
              (v_order.user_id, v_order.course_id, 'payment_expired',
               'Pembayaran kedaluwarsa',
               'Batas waktu pembayaran kursus ' || coalesce(v_course_title, '') ||
               ' telah lewat. Silakan buat pembayaran baru.');
          else
            insert into public.notifications
              (user_id, course_id, type, title, message)
            values
              (v_order.user_id, v_order.course_id, 'payment_failed',
               'Pembayaran gagal',
               'Pembayaran kursus ' || coalesce(v_course_title, '') ||
               ' gagal. Silakan coba lagi.');
          end if;
        end if;
      end if;
    end if;

    update public.payment_events
    set processing_status = 'processed', processed_at = now()
    where id = v_event_id;

    return jsonb_build_object(
      'duplicate', false,
      'already_paid', v_order_was_paid,
      'access_granted', v_access_granted,
      'order_id', v_order.id,
      'payment_id', v_payment.id
    );
  end if;

  select * into v_subscription
  from public.subscriptions
  where id = v_payment.subscription_id
  for update;

  if v_subscription.id is null then
    raise exception 'Langganan tidak ditemukan';
  end if;
  if v_subscription.user_id <> v_payment.user_id then
    raise exception 'Data pembayaran tidak konsisten';
  end if;

  if v_payment.status = 'paid' then
    update public.payment_events
    set processing_status = 'processed', processed_at = now()
    where id = v_event_id;

    return jsonb_build_object(
      'duplicate', false,
      'already_paid', true,
      'subscription_id', v_subscription.id,
      'payment_id', v_payment.id
    );
  end if;

  if p_payment_status = 'paid' then
    update public.payments
    set status = 'paid',
        provider_status = p_provider_status,
        paid_at = coalesce(paid_at, now()),
        raw_notification_reference = p_event_key,
        updated_at = now()
    where id = v_payment.id;

    if v_subscription.status = 'pending' then
      -- Baris pending menyimpan durasi yang dibeli pada selisih periode.
      v_duration := v_subscription.expires_at - v_subscription.started_at;

      select max(s.expires_at) into v_existing_expiry
      from public.subscriptions s
      where s.user_id = v_subscription.user_id
        and s.id <> v_subscription.id
        and s.status = 'active'
        and s.expires_at > now();

      v_started_at := greatest(now(), coalesce(v_existing_expiry, now()));

      update public.subscriptions
      set status = 'active',
          started_at = v_started_at,
          expires_at = v_started_at + v_duration
      where id = v_subscription.id;

      select name into v_plan_name
      from public.plans
      where id = v_subscription.plan_id;

      insert into public.notifications
        (user_id, type, title, message)
      values
        (v_subscription.user_id, 'subscription_active',
         'Langganan aktif',
         'Pembayaran paket ' || coalesce(v_plan_name, 'langganan') ||
         ' berhasil. Langganan aktif sampai ' ||
         to_char(v_started_at + v_duration, 'DD-MM-YYYY HH24:MI') || '.');

      v_subscription_activated := true;
    end if;
  elsif p_payment_status = 'pending' then
    update public.payments
    set status = 'pending',
        provider_status = p_provider_status,
        raw_notification_reference = p_event_key,
        updated_at = now()
    where id = v_payment.id and status <> 'paid';
  elsif p_payment_status in ('failed', 'expired') then
    update public.payments
    set status = p_payment_status,
        provider_status = p_provider_status,
        raw_notification_reference = p_event_key,
        updated_at = now()
    where id = v_payment.id and status <> 'paid';

    if v_subscription.status = 'pending' then
      update public.subscriptions
      set status = 'cancelled'
      where id = v_subscription.id;
    end if;
  end if;

  update public.payment_events
  set processing_status = 'processed', processed_at = now()
  where id = v_event_id;

  return jsonb_build_object(
    'duplicate', false,
    'already_paid', false,
    'subscription_activated', v_subscription_activated,
    'subscription_id', v_subscription.id,
    'payment_id', v_payment.id
  );
end;
$$;

revoke all on function public.process_midtrans_notification(
  text, text, text, text, public.payment_status, integer, text
) from public, anon, authenticated;

grant execute on function public.process_midtrans_notification(
  text, text, text, text, public.payment_status, integer, text
) to service_role;
