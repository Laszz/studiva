-- T38 — moderasi ulasan oleh Admin: sembunyikan dengan alasan/catatan, tampilkan kembali, audit.
alter table public.reviews
  add column hidden_reason text,
  add column hidden_note text,
  add column hidden_by uuid references public.profiles (id),
  add column hidden_at timestamptz;

-- Ulasan yang sudah tersembunyi sebelum moderasi tersedia tetap dipertahankan
-- dengan metadata minimal agar lolos constraint di bawah.
update public.reviews
set hidden_reason = 'Disembunyikan sebelum moderasi ulasan',
    hidden_at = coalesce(updated_at, created_at, now())
where not is_visible;

alter table public.reviews
  add constraint reviews_hidden_metadata_check check (
    (
      is_visible
      and hidden_reason is null
      and hidden_note is null
      and hidden_by is null
      and hidden_at is null
    )
    or (
      not is_visible
      and hidden_reason is not null
      and char_length(btrim(hidden_reason)) between 1 and 100
      and (hidden_note is null or char_length(btrim(hidden_note)) between 1 and 500)
      and hidden_at is not null
    )
  );

create index reviews_visibility_created_idx
  on public.reviews (is_visible, created_at desc, id desc);

create or replace function public.admin_list_reviews()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_reviews jsonb := '[]'::jsonb;
begin
  if not public.is_admin() then
    raise exception 'Akses ditolak';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'course_id', r.course_id,
      'course_title', co.title,
      'course_slug', co.slug,
      'rating', r.rating,
      'comment', r.comment,
      'is_visible', r.is_visible,
      'hidden_reason', r.hidden_reason,
      'hidden_note', r.hidden_note,
      'hidden_at', r.hidden_at,
      'created_at', r.created_at,
      'updated_at', r.updated_at
    )
    order by r.is_visible asc, r.created_at desc, r.id desc
  ), '[]'::jsonb)
  into v_reviews
  from public.reviews r
  join public.courses co on co.id = r.course_id;

  return jsonb_build_object('reviews', v_reviews);
end;
$$;

revoke all on function public.admin_list_reviews() from public, anon;
grant execute on function public.admin_list_reviews() to authenticated;

create or replace function public.admin_hide_review(
  p_review_id uuid,
  p_reason text,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_review public.reviews%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Akses ditolak';
  end if;
  if p_review_id is null then
    raise exception 'Ulasan tidak ditemukan';
  end if;
  if v_reason is null then
    raise exception 'Alasan wajib diisi';
  end if;
  if char_length(v_reason) > 100 then
    raise exception 'Alasan maksimal 100 karakter';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Catatan maksimal 500 karakter';
  end if;

  select * into v_review
  from public.reviews
  where id = p_review_id
  for update;

  if v_review.id is null then
    raise exception 'Ulasan tidak ditemukan';
  end if;
  if not v_review.is_visible then
    raise exception 'Ulasan sudah disembunyikan';
  end if;

  update public.reviews
  set is_visible = false,
      hidden_reason = v_reason,
      hidden_note = v_note,
      hidden_by = auth.uid(),
      hidden_at = now()
  where id = v_review.id
  returning * into v_review;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    'review_hide',
    'review',
    v_review.id,
    jsonb_build_object(
      'review_id', v_review.id,
      'course_id', v_review.course_id,
      'rating', v_review.rating,
      'previous_visible', true,
      'visible', false,
      'reason', v_review.hidden_reason,
      'note', v_review.hidden_note
    )
  );

  return jsonb_build_object(
    'id', v_review.id,
    'is_visible', v_review.is_visible,
    'hidden_reason', v_review.hidden_reason,
    'hidden_note', v_review.hidden_note,
    'hidden_at', v_review.hidden_at
  );
end;
$$;

revoke all on function public.admin_hide_review(uuid, text, text) from public, anon;
grant execute on function public.admin_hide_review(uuid, text, text) to authenticated;

create or replace function public.admin_restore_review(p_review_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_review public.reviews%rowtype;
  v_previous_reason text;
  v_previous_note text;
begin
  if not public.is_admin() then
    raise exception 'Akses ditolak';
  end if;
  if p_review_id is null then
    raise exception 'Ulasan tidak ditemukan';
  end if;

  select * into v_review
  from public.reviews
  where id = p_review_id
  for update;

  if v_review.id is null then
    raise exception 'Ulasan tidak ditemukan';
  end if;
  if v_review.is_visible then
    raise exception 'Ulasan sudah ditampilkan';
  end if;

  v_previous_reason := v_review.hidden_reason;
  v_previous_note := v_review.hidden_note;

  update public.reviews
  set is_visible = true,
      hidden_reason = null,
      hidden_note = null,
      hidden_by = null,
      hidden_at = null
  where id = v_review.id
  returning * into v_review;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    'review_restore',
    'review',
    v_review.id,
    jsonb_build_object(
      'review_id', v_review.id,
      'course_id', v_review.course_id,
      'rating', v_review.rating,
      'previous_visible', false,
      'visible', true,
      'previous_reason', v_previous_reason,
      'previous_note', v_previous_note
    )
  );

  return jsonb_build_object(
    'id', v_review.id,
    'is_visible', v_review.is_visible,
    'hidden_reason', v_review.hidden_reason,
    'hidden_note', v_review.hidden_note,
    'hidden_at', v_review.hidden_at
  );
end;
$$;

revoke all on function public.admin_restore_review(uuid) from public, anon;
grant execute on function public.admin_restore_review(uuid) to authenticated;

notify pgrst, 'reload schema';
