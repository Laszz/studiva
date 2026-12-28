-- T37 — pencatatan refund manual oleh Admin.
create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.payments (id),
  user_id uuid not null references public.profiles (id),
  order_id uuid references public.orders (id),
  subscription_id uuid references public.subscriptions (id),
  amount integer not null check (amount > 0),
  currency text not null default 'IDR',
  status public.refund_status not null,
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  refund_date date not null,
  process_reference text not null check (char_length(btrim(process_reference)) between 1 and 160),
  recorded_by uuid not null references public.profiles (id),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint refunds_target_check check (
    (order_id is not null and subscription_id is null)
    or (order_id is null and subscription_id is not null)
  ),
  constraint refunds_completed_check check (
    (status = 'refund_pending' and completed_at is null)
    or (status = 'refunded' and completed_at is not null)
  )
);

create index refunds_created_idx on public.refunds (created_at desc);
create index refunds_order_idx on public.refunds (order_id) where order_id is not null;
create index refunds_subscription_idx on public.refunds (subscription_id) where subscription_id is not null;

alter table public.refunds enable row level security;
create policy refunds_admin_read on public.refunds for select to authenticated
  using (public.is_admin());

revoke all on public.refunds from public, anon, authenticated;
grant select on public.refunds to authenticated;
grant all on public.refunds to service_role;

create or replace function public.admin_record_refund(
  p_payment_id uuid,
  p_amount integer,
  p_reason text,
  p_status public.refund_status,
  p_refund_date date,
  p_reference text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_reference text := nullif(btrim(coalesce(p_reference, '')), '');
  v_payment public.payments%rowtype;
  v_order public.orders%rowtype;
  v_subscription public.subscriptions%rowtype;
  v_refund public.refunds%rowtype;
  v_previous_status text;
  v_payment_status text;
  v_target_type text;
  v_access_revoked integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Akses ditolak';
  end if;
  if p_payment_id is null then
    raise exception 'Pembayaran tidak ditemukan';
  end if;
  if p_status is null then
    raise exception 'Status refund tidak valid';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Nominal refund harus lebih dari 0';
  end if;
  if v_reason is null then
    raise exception 'Alasan refund wajib diisi';
  end if;
  if char_length(v_reason) > 500 then
    raise exception 'Alasan refund maksimal 500 karakter';
  end if;
  if p_refund_date is null then
    raise exception 'Tanggal refund wajib diisi';
  end if;
  if v_reference is null then
    raise exception 'Referensi proses wajib diisi';
  end if;
  if char_length(v_reference) > 160 then
    raise exception 'Referensi proses maksimal 160 karakter';
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id
  for update;

  if v_payment.id is null then
    raise exception 'Pembayaran tidak ditemukan';
  end if;
  if v_payment.status <> 'paid' then
    raise exception 'Hanya pembayaran lunas yang dapat direfund';
  end if;
  if p_amount > v_payment.amount then
    raise exception 'Nominal refund melebihi nominal pembayaran';
  end if;
  if exists (
    select 1 from public.refunds r where r.payment_id = v_payment.id
  ) then
    raise exception 'Refund untuk pembayaran ini sudah tercatat';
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
    if v_order.status <> 'paid' then
      raise exception 'Order tidak dapat direfund';
    end if;

    v_target_type := 'order';
    v_previous_status := v_order.status::text;

    update public.orders
    set status = case
                   when p_status = 'refund_pending' then 'refund_pending'::public.order_status
                   else 'refunded'::public.order_status
                 end,
        updated_at = now()
    where id = v_order.id;
  else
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
    if v_subscription.status not in ('active', 'expired') then
      raise exception 'Langganan tidak dapat direfund';
    end if;

    v_target_type := 'subscription';
    v_previous_status := v_subscription.status::text;

    update public.subscriptions
    set status = case
                   when p_status = 'refund_pending' then 'refund_pending'::public.subscription_status
                   else 'refunded'::public.subscription_status
                 end
    where id = v_subscription.id;
  end if;

  insert into public.refunds (
    payment_id, user_id, order_id, subscription_id, amount, currency,
    status, reason, refund_date, process_reference, recorded_by, completed_at
  )
  values (
    v_payment.id, v_payment.user_id, v_payment.order_id, v_payment.subscription_id,
    p_amount, v_payment.currency, p_status, v_reason, p_refund_date, v_reference,
    auth.uid(), case when p_status = 'refunded' then now() else null end
  )
  returning * into v_refund;

  if p_status = 'refunded' then
    update public.payments
    set status = 'refunded',
        updated_at = now()
    where id = v_payment.id;

    if v_payment.order_id is not null then
      update public.enrollments
      set revoked_at = now()
      where user_id = v_payment.user_id
        and course_id = v_order.course_id
        and order_id = v_order.id
        and revoked_at is null;
    else
      update public.enrollments
      set revoked_at = now()
      where user_id = v_payment.user_id
        and subscription_id = v_subscription.id
        and revoked_at is null;
    end if;
    get diagnostics v_access_revoked = row_count;
  end if;

  v_payment_status := case when p_status = 'refunded' then 'refunded' else v_payment.status::text end;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    'refund_record',
    'refund',
    v_refund.id,
    jsonb_build_object(
      'payment_id', v_payment.id,
      'target_type', v_target_type,
      'order_id', v_refund.order_id,
      'subscription_id', v_refund.subscription_id,
      'user_id', v_refund.user_id,
      'amount', v_refund.amount,
      'currency', v_refund.currency,
      'status', v_refund.status,
      'reason', v_refund.reason,
      'refund_date', v_refund.refund_date::text,
      'process_reference', v_refund.process_reference,
      'previous_status', v_previous_status,
      'payment_status', v_payment_status,
      'gateway_status', v_payment.provider_status,
      'gateway_note_unchanged', true,
      'access_revoked_count', v_access_revoked
    )
  );

  if p_status = 'refunded' then
    insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
    values (
      auth.uid(),
      'refund_complete',
      'refund',
      v_refund.id,
      jsonb_build_object(
        'payment_id', v_payment.id,
        'target_type', v_target_type,
        'order_id', v_refund.order_id,
        'subscription_id', v_refund.subscription_id,
        'user_id', v_refund.user_id,
        'amount', v_refund.amount,
        'previous_status', 'refund_pending',
        'status', 'refunded',
        'payment_status', 'refunded',
        'gateway_status', v_payment.provider_status,
        'gateway_note_unchanged', true,
        'access_revoked_count', v_access_revoked
      )
    );
  end if;

  return jsonb_build_object(
    'refund_id', v_refund.id,
    'payment_id', v_refund.payment_id,
    'target_type', v_target_type,
    'order_id', v_refund.order_id,
    'subscription_id', v_refund.subscription_id,
    'amount', v_refund.amount,
    'currency', v_refund.currency,
    'status', v_refund.status,
    'payment_status', v_payment_status,
    'access_revoked_count', v_access_revoked
  );
end;
$$;

revoke all on function public.admin_record_refund(
  uuid, integer, text, public.refund_status, date, text
) from public, anon;
grant execute on function public.admin_record_refund(
  uuid, integer, text, public.refund_status, date, text
) to authenticated;

create or replace function public.admin_complete_refund(p_refund_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_refund public.refunds%rowtype;
  v_payment public.payments%rowtype;
  v_order public.orders%rowtype;
  v_subscription public.subscriptions%rowtype;
  v_target_type text;
  v_access_revoked integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Akses ditolak';
  end if;
  if p_refund_id is null then
    raise exception 'Refund tidak ditemukan';
  end if;

  select * into v_refund
  from public.refunds
  where id = p_refund_id
  for update;

  if v_refund.id is null then
    raise exception 'Refund tidak ditemukan';
  end if;
  if v_refund.status = 'refunded' then
    raise exception 'Refund sudah selesai';
  end if;

  select * into v_payment
  from public.payments
  where id = v_refund.payment_id
  for update;

  if v_payment.id is null then
    raise exception 'Pembayaran tidak ditemukan';
  end if;
  if v_payment.status <> 'paid' then
    raise exception 'Pembayaran tidak dapat direfund';
  end if;

  if v_refund.order_id is not null then
    select * into v_order
    from public.orders
    where id = v_refund.order_id
    for update;

    if v_order.id is null then
      raise exception 'Order tidak ditemukan';
    end if;
    if v_order.user_id <> v_payment.user_id then
      raise exception 'Data pembayaran tidak konsisten';
    end if;
    if v_order.status <> 'refund_pending' then
      raise exception 'Status order tidak konsisten';
    end if;

    v_target_type := 'order';
    update public.orders
    set status = 'refunded',
        updated_at = now()
    where id = v_order.id;

    update public.enrollments
    set revoked_at = now()
    where user_id = v_payment.user_id
      and course_id = v_order.course_id
      and order_id = v_order.id
      and revoked_at is null;
  elsif v_refund.subscription_id is not null then
    select * into v_subscription
    from public.subscriptions
    where id = v_refund.subscription_id
    for update;

    if v_subscription.id is null then
      raise exception 'Langganan tidak ditemukan';
    end if;
    if v_subscription.user_id <> v_payment.user_id then
      raise exception 'Data pembayaran tidak konsisten';
    end if;
    if v_subscription.status <> 'refund_pending' then
      raise exception 'Status langganan tidak konsisten';
    end if;

    v_target_type := 'subscription';
    update public.subscriptions
    set status = 'refunded'
    where id = v_subscription.id;

    update public.enrollments
    set revoked_at = now()
    where user_id = v_payment.user_id
      and subscription_id = v_subscription.id
      and revoked_at is null;
  else
    raise exception 'Target refund tidak ditemukan';
  end if;
  get diagnostics v_access_revoked = row_count;

  update public.refunds
  set status = 'refunded',
      completed_at = now(),
      updated_at = now()
  where id = v_refund.id
  returning * into v_refund;

  update public.payments
  set status = 'refunded',
      updated_at = now()
  where id = v_payment.id;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    'refund_complete',
    'refund',
    v_refund.id,
    jsonb_build_object(
      'payment_id', v_payment.id,
      'target_type', v_target_type,
      'order_id', v_refund.order_id,
      'subscription_id', v_refund.subscription_id,
      'user_id', v_refund.user_id,
      'amount', v_refund.amount,
      'currency', v_refund.currency,
      'previous_status', 'refund_pending',
      'status', 'refunded',
      'payment_status', 'refunded',
      'gateway_status', v_payment.provider_status,
      'gateway_note_unchanged', true,
      'access_revoked_count', v_access_revoked
    )
  );

  return jsonb_build_object(
    'refund_id', v_refund.id,
    'payment_id', v_refund.payment_id,
    'target_type', v_target_type,
    'order_id', v_refund.order_id,
    'subscription_id', v_refund.subscription_id,
    'amount', v_refund.amount,
    'currency', v_refund.currency,
    'status', v_refund.status,
    'payment_status', 'refunded',
    'access_revoked_count', v_access_revoked
  );
end;
$$;

revoke all on function public.admin_complete_refund(uuid) from public, anon;
grant execute on function public.admin_complete_refund(uuid) to authenticated;
