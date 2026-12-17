create or replace function public.admin_set_active(p_user_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path to 'public', 'auth'
as $$
begin
  if not public.is_admin() then raise exception 'Akses ditolak'; end if;
  if p_user_id = auth.uid() then
    raise exception 'Tidak dapat mengubah status akun sendiri';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'Pengguna tidak ditemukan';
  end if;
  update public.profiles set is_active = p_active where id = p_user_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'set_active', 'profile', p_user_id, jsonb_build_object('is_active', p_active));
end;
$$;

create or replace function public.admin_set_user_role(p_user_id uuid, p_role user_role)
returns void
language plpgsql
security definer
set search_path to 'public', 'auth'
as $$
begin
  if not public.is_admin() then raise exception 'Akses ditolak'; end if;
  if p_user_id = auth.uid() then
    raise exception 'Tidak dapat mengubah role akun sendiri';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'Pengguna tidak ditemukan';
  end if;
  update public.profiles set role = p_role where id = p_user_id;
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'set_role', 'profile', p_user_id, jsonb_build_object('role', p_role));
end;
$$;

revoke execute on function public.admin_set_active(uuid, boolean) from anon;
revoke execute on function public.admin_set_user_role(uuid, user_role) from anon;
