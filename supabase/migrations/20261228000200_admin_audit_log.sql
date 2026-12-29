-- T40 - audit log: daftar baca-saja, filter, pagination, metadata aman, trigger koreksi sertifikat

create index if not exists audit_logs_created_at_idx
  on public.audit_logs (created_at desc, id desc);
create index if not exists audit_logs_actor_idx
  on public.audit_logs (actor_user_id, created_at desc);
create index if not exists audit_logs_action_idx
  on public.audit_logs (action, created_at desc);
create index if not exists audit_logs_entity_idx
  on public.audit_logs (entity_type, created_at desc);

-- Hanya key metadata yang aman & dikenal yang boleh ditampilkan ke halaman audit.
create or replace function public.audit_safe_metadata(p_metadata jsonb)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
  from jsonb_each(
    case
      when jsonb_typeof(p_metadata) = 'object' then p_metadata
      else '{}'::jsonb
    end
  ) as e(key, value)
  where e.key = any (array[
    'role', 'is_active', 'decision', 'notes', 'note', 'reason',
    'previous_reason', 'previous_note',
    'payment_id', 'order_id', 'subscription_id', 'user_id', 'course_id',
    'review_id', 'certificate_id',
    'target_type', 'amount', 'currency', 'status', 'previous_status',
    'payment_status', 'provider_status', 'gateway_status',
    'gateway_note_unchanged', 'access_revoked_count', 'refund_date',
    'rating', 'previous_visible', 'visible',
    'certificate_number', 'previous_certificate_number',
    'previous_revoked', 'revoked'
  ]::text[])
    and jsonb_typeof(e.value) in ('string', 'number', 'boolean', 'null');
$$;

create or replace function public.admin_list_audit_logs(
  p_actor uuid default null,
  p_action text default null,
  p_entity_type text default null,
  p_from date default null,
  p_to date default null,
  p_page integer default 1,
  p_page_size integer default 10
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_page integer := coalesce(p_page, 1);
  v_page_size integer := coalesce(p_page_size, 10);
  v_action text := nullif(btrim(coalesce(p_action, '')), '');
  v_entity text := nullif(btrim(coalesce(p_entity_type, '')), '');
  v_from_ts timestamptz;
  v_to_ts timestamptz;
  v_total bigint;
  v_items jsonb;
  v_actors jsonb;
  v_actions jsonb;
  v_entities jsonb;
begin
  if not public.is_admin() then
    raise exception 'Akses ditolak';
  end if;
  if v_page < 1 then
    raise exception 'Halaman tidak valid';
  end if;
  if v_page_size < 1 or v_page_size > 50 then
    raise exception 'Ukuran halaman tidak valid';
  end if;
  if p_from is not null and p_to is not null and p_from > p_to then
    raise exception 'Tanggal mulai tidak boleh melebihi tanggal selesai.';
  end if;

  v_from_ts := case
    when p_from is null then null
    else p_from::timestamp at time zone 'Asia/Jakarta'
  end;
  v_to_ts := case
    when p_to is null then null
    else (p_to + 1)::timestamp at time zone 'Asia/Jakarta'
  end;

  select count(*)
  into v_total
  from public.audit_logs l
  where (p_actor is null or l.actor_user_id = p_actor)
    and (v_action is null or l.action = v_action)
    and (v_entity is null or l.entity_type = v_entity)
    and (v_from_ts is null or l.created_at >= v_from_ts)
    and (v_to_ts is null or l.created_at < v_to_ts);

  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb)
  into v_items
  from (
    select
      l.id,
      l.actor_user_id,
      coalesce(
        nullif(btrim(p.full_name), ''),
        split_part(u.email, '@', 1),
        'Sistem'
      ) as actor_name,
      u.email::text as actor_email,
      l.action,
      l.entity_type,
      l.entity_id,
      public.audit_safe_metadata(l.metadata) as metadata,
      l.created_at
    from public.audit_logs l
    left join public.profiles p on p.id = l.actor_user_id
    left join auth.users u on u.id = l.actor_user_id
    where (p_actor is null or l.actor_user_id = p_actor)
      and (v_action is null or l.action = v_action)
      and (v_entity is null or l.entity_type = v_entity)
      and (v_from_ts is null or l.created_at >= v_from_ts)
      and (v_to_ts is null or l.created_at < v_to_ts)
    order by l.created_at desc, l.id desc
    limit v_page_size
    offset (v_page - 1) * v_page_size
  ) x;

  select coalesce(
    jsonb_agg(jsonb_build_object('id', x.id, 'label', x.label) order by x.label),
    '[]'::jsonb
  )
  into v_actors
  from (
    select
      l.actor_user_id as id,
      coalesce(
        nullif(btrim(p.full_name), ''),
        split_part(u.email, '@', 1),
        'Sistem'
      ) || case
        when u.email is not null then ' (' || u.email::text || ')'
        else ''
      end as label
    from (
      select distinct actor_user_id
      from public.audit_logs
      where actor_user_id is not null
    ) l
    left join public.profiles p on p.id = l.actor_user_id
    left join auth.users u on u.id = l.actor_user_id
  ) x;

  select coalesce(jsonb_agg(action order by action), '[]'::jsonb)
  into v_actions
  from (select distinct action from public.audit_logs) s;

  select coalesce(jsonb_agg(entity_type order by entity_type), '[]'::jsonb)
  into v_entities
  from (select distinct entity_type from public.audit_logs) s;

  return jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'page', v_page,
    'page_size', v_page_size,
    'total_pages', case
      when v_total = 0 then 0
      else ceil(v_total::numeric / v_page_size)::integer
    end,
    'filters', jsonb_build_object(
      'actors', v_actors,
      'actions', v_actions,
      'entities', v_entities
    )
  );
end;
$$;

revoke all on function public.audit_safe_metadata(jsonb) from public, anon, authenticated;
revoke all on function public.admin_list_audit_logs(uuid, text, text, date, date, integer, integer)
  from public, anon;
grant execute on function public.admin_list_audit_logs(uuid, text, text, date, date, integer, integer)
  to authenticated;

-- Koreksi sertifikat oleh Admin (atau service) selalu dicatat ke audit log.
create or replace function public.log_certificate_correction()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if new.certificate_number is not distinct from old.certificate_number
     and new.issued_at is not distinct from old.issued_at
     and new.file_path is not distinct from old.file_path
     and new.revoked_at is not distinct from old.revoked_at
     and new.user_id is not distinct from old.user_id
     and new.course_id is not distinct from old.course_id then
    return new;
  end if;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    'certificate_correct',
    'certificate',
    new.id,
    jsonb_build_object(
      'certificate_id', new.id,
      'user_id', new.user_id,
      'course_id', new.course_id,
      'previous_certificate_number', old.certificate_number,
      'certificate_number', new.certificate_number,
      'previous_revoked', old.revoked_at is not null,
      'revoked', new.revoked_at is not null
    )
  );
  return new;
end;
$$;

drop trigger if exists certificates_audit_correction on public.certificates;
create trigger certificates_audit_correction
after update on public.certificates
for each row execute function public.log_certificate_correction();

notify pgrst, 'reload schema';
