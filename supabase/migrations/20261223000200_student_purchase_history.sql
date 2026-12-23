-- T30 — riwayat pembelian siswa: daftar, detail, filter, dan pagination
create index if not exists payments_order_created_idx
  on public.payments (order_id, created_at desc);

create or replace function public.student_purchase_history(
  p_status text default null,
  p_page integer default 1,
  p_page_size integer default 6
)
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
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_size integer := least(greatest(coalesce(p_page_size, 6), 1), 20);
  v_total bigint := 0;
  v_items jsonb := '[]'::jsonb;
  v_counts jsonb;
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

  if v_status = 'all' then
    v_status := null;
  end if;
  if v_status is not null
    and v_status not in ('pending', 'paid', 'failed', 'expired', 'cancelled') then
    raise exception 'Status pesanan tidak valid';
  end if;

  select jsonb_build_object(
    'all', count(*),
    'pending', count(*) filter (where o.status = 'pending'),
    'paid', count(*) filter (where o.status = 'paid'),
    'failed', count(*) filter (where o.status = 'failed'),
    'expired', count(*) filter (where o.status = 'expired'),
    'cancelled', count(*) filter (where o.status = 'cancelled')
  )
  into v_counts
  from public.orders o
  where o.user_id = v_uid;

  select count(*) into v_total
  from public.orders o
  where o.user_id = v_uid
    and (v_status is null or o.status = v_status::public.order_status);

  with filtered as (
    select
      o.id,
      o.course_id,
      o.status,
      o.amount,
      o.currency,
      o.created_at,
      o.expires_at,
      o.paid_at,
      c.title as course_title,
      c.slug as course_slug,
      c.status as course_status,
      c.access_type as course_access_type
    from public.orders o
    join public.courses c on c.id = o.course_id
    where o.user_id = v_uid
      and (v_status is null or o.status = v_status::public.order_status)
    order by o.created_at desc, o.id desc
    limit v_size
    offset (v_page - 1) * v_size
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', f.id,
      'status', f.status,
      'amount', f.amount,
      'currency', f.currency,
      'created_at', f.created_at,
      'expires_at', f.expires_at,
      'paid_at', f.paid_at,
      'course', jsonb_build_object(
        'id', f.course_id,
        'title', f.course_title,
        'slug', f.course_slug,
        'status', f.course_status,
        'available', f.course_status = 'published' and f.course_access_type = 'lifetime'
      ),
      'can_retry', (
        f.status in ('failed', 'expired')
        and f.course_status = 'published'
        and f.course_access_type = 'lifetime'
        and not exists (
          select 1 from public.enrollments e
          where e.user_id = v_uid
            and e.course_id = f.course_id
            and e.access_source = 'lifetime'
            and e.revoked_at is null
        )
      ),
      'payments', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', p.id,
            'status', p.status,
            'provider', p.provider,
            'amount', p.amount,
            'currency', p.currency,
            'created_at', p.created_at,
            'paid_at', p.paid_at
          ) order by p.created_at desc, p.id desc
        )
        from public.payments p
        where p.order_id = f.id
      ), '[]'::jsonb)
    ) order by f.created_at desc, f.id desc
  ), '[]'::jsonb)
  into v_items
  from filtered f;

  return jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'page', v_page,
    'page_size', v_size,
    'total_pages', case
      when v_total = 0 then 0
      else ceil(v_total::numeric / v_size)::integer
    end,
    'counts', v_counts
  );
end;
$$;

revoke all on function public.student_purchase_history(text, integer, integer) from public, anon;
grant execute on function public.student_purchase_history(text, integer, integer) to authenticated, service_role;
