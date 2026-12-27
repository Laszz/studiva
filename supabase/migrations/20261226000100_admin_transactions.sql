alter table public.payments
  add column needs_review boolean not null default false,
  add column review_reason text,
  add column review_flagged_at timestamptz,
  add column review_flagged_by uuid references public.profiles (id),
  add constraint payments_review_state_check check (
    (
      needs_review
      and nullif(btrim(review_reason), '') is not null
      and char_length(review_reason) <= 500
      and review_flagged_at is not null
      and review_flagged_by is not null
    )
    or (
      not needs_review
      and review_reason is null
      and review_flagged_at is null
      and review_flagged_by is null
    )
  );

create or replace function public.admin_set_payment_review(
  p_payment_id uuid,
  p_flag boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_payment public.payments%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Akses ditolak';
  end if;
  if p_flag is null then
    raise exception 'Status pemeriksaan tidak valid';
  end if;
  if p_flag and v_reason is null then
    raise exception 'Alasan pemeriksaan wajib diisi';
  end if;
  if char_length(coalesce(v_reason, '')) > 500 then
    raise exception 'Alasan pemeriksaan maksimal 500 karakter';
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id
  for update;

  if v_payment.id is null then
    raise exception 'Transaksi tidak ditemukan';
  end if;

  update public.payments
  set needs_review = p_flag,
      review_reason = case when p_flag then v_reason else null end,
      review_flagged_at = case when p_flag then now() else null end,
      review_flagged_by = case when p_flag then auth.uid() else null end
  where id = p_payment_id
  returning * into v_payment;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    case when p_flag then 'payment_flag_review' else 'payment_clear_review' end,
    'payment',
    p_payment_id,
    jsonb_build_object(
      'reason', v_reason,
      'payment_status', v_payment.status,
      'provider_status', v_payment.provider_status,
      'order_id', v_payment.order_id,
      'subscription_id', v_payment.subscription_id
    )
  );

  return jsonb_build_object(
    'payment_id', v_payment.id,
    'needs_review', v_payment.needs_review,
    'review_reason', v_payment.review_reason,
    'review_flagged_at', v_payment.review_flagged_at
  );
end;
$$;

revoke all on function public.admin_set_payment_review(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_payment_review(uuid, boolean, text) to authenticated;
