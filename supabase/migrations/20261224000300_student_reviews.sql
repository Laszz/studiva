-- T33 - ulasan siswa: milik sendiri, akses sah, rating 1-5, komentar 5-1000, satu per kursus
alter table public.reviews
  add constraint reviews_comment_length_check
  check (comment is not null and char_length(btrim(comment)) between 5 and 1000);

drop policy if exists reviews_read on public.reviews;
drop policy if exists reviews_insert on public.reviews;
drop policy if exists reviews_update on public.reviews;
drop policy if exists reviews_delete on public.reviews;
drop policy if exists active_only_reviews on public.reviews;

revoke all on table public.reviews from public, anon, authenticated;
grant all on table public.reviews to service_role;

create or replace view public.public_reviews
with (security_barrier = true, security_invoker = false) as
select id, course_id, rating, comment, created_at, updated_at
from public.reviews
where is_visible;

revoke all on table public.public_reviews from public, anon, authenticated;
grant select on table public.public_reviews to anon, authenticated, service_role;

create or replace function public.student_review_overview()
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
  v_reviews jsonb := '[]'::jsonb;
  v_courses jsonb := '[]'::jsonb;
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
      'course_id', x.course_id,
      'course_title', x.course_title,
      'course_slug', x.course_slug,
      'rating', x.rating,
      'comment', x.comment,
      'is_visible', x.is_visible,
      'created_at', x.created_at,
      'updated_at', x.updated_at,
      'has_access', x.has_access
    ) order by x.updated_at desc, x.id desc
  ), '[]'::jsonb)
  into v_reviews
  from (
    select
      r.id,
      r.course_id,
      co.title as course_title,
      co.slug as course_slug,
      r.rating,
      r.comment,
      r.is_visible,
      r.created_at,
      r.updated_at,
      public.has_course_access(co.id) as has_access
    from public.reviews r
    join public.courses co on co.id = r.course_id
    where r.user_id = v_uid
  ) x;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'course_id', x.id,
      'title', x.title,
      'slug', x.slug,
      'teacher_name', x.teacher_name
    ) order by x.title, x.id
  ), '[]'::jsonb)
  into v_courses
  from (
    select
      co.id,
      co.title,
      co.slug,
      coalesce(
        nullif(trim(tp.display_name), ''),
        nullif(trim(tpf.full_name), ''),
        'Guru Studiva'
      ) as teacher_name
    from public.courses co
    left join public.teacher_profiles tp on tp.user_id = co.teacher_id
    left join public.profiles tpf on tpf.id = co.teacher_id
    where co.status = 'published'
      and public.has_course_access(co.id)
      and not exists (
        select 1 from public.reviews r
        where r.user_id = v_uid and r.course_id = co.id
      )
  ) x;

  return jsonb_build_object(
    'reviews', v_reviews,
    'available_courses', v_courses
  );
end;
$$;

revoke all on function public.student_review_overview() from public, anon;
grant execute on function public.student_review_overview() to authenticated, service_role;

create or replace function public.create_student_review(
  p_course_id uuid,
  p_rating integer,
  p_comment text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_role public.user_role;
  v_active boolean;
  v_comment text := btrim(p_comment);
  v_review public.reviews;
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

  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Rating harus 1 sampai 5';
  end if;

  if v_comment is null or char_length(v_comment) < 5 or char_length(v_comment) > 1000 then
    raise exception 'Komentar harus 5 sampai 1000 karakter';
  end if;

  if not exists (
    select 1 from public.courses
    where id = p_course_id and status = 'published'
  ) then
    raise exception 'Kursus tidak ditemukan';
  end if;

  if not public.has_course_access(p_course_id) then
    raise exception 'Kamu tidak memiliki akses ke kursus ini';
  end if;

  if exists (
    select 1 from public.reviews
    where user_id = v_uid and course_id = p_course_id
  ) then
    raise exception 'Kamu sudah memiliki ulasan untuk kursus ini';
  end if;

  begin
    insert into public.reviews (user_id, course_id, rating, comment)
    values (v_uid, p_course_id, p_rating, v_comment)
    returning * into v_review;
  exception when unique_violation then
    raise exception 'Kamu sudah memiliki ulasan untuk kursus ini';
  end;

  return jsonb_build_object(
    'id', v_review.id,
    'course_id', v_review.course_id,
    'rating', v_review.rating,
    'comment', v_review.comment,
    'is_visible', v_review.is_visible,
    'created_at', v_review.created_at,
    'updated_at', v_review.updated_at
  );
end;
$$;

revoke all on function public.create_student_review(uuid, integer, text) from public, anon;
grant execute on function public.create_student_review(uuid, integer, text) to authenticated, service_role;

create or replace function public.update_student_review(
  p_review_id uuid,
  p_rating integer,
  p_comment text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_role public.user_role;
  v_active boolean;
  v_comment text := btrim(p_comment);
  v_review public.reviews;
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

  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Rating harus 1 sampai 5';
  end if;

  if v_comment is null or char_length(v_comment) < 5 or char_length(v_comment) > 1000 then
    raise exception 'Komentar harus 5 sampai 1000 karakter';
  end if;

  select * into v_review
  from public.reviews
  where id = p_review_id and user_id = v_uid
  for update;

  if v_review.id is null then
    raise exception 'Ulasan tidak ditemukan';
  end if;

  if not public.has_course_access(v_review.course_id) then
    raise exception 'Kamu tidak memiliki akses ke kursus ini';
  end if;

  update public.reviews
  set rating = p_rating,
      comment = v_comment,
      updated_at = now()
  where id = v_review.id
  returning * into v_review;

  return jsonb_build_object(
    'id', v_review.id,
    'course_id', v_review.course_id,
    'rating', v_review.rating,
    'comment', v_review.comment,
    'is_visible', v_review.is_visible,
    'created_at', v_review.created_at,
    'updated_at', v_review.updated_at
  );
end;
$$;

revoke all on function public.update_student_review(uuid, integer, text) from public, anon;
grant execute on function public.update_student_review(uuid, integer, text) to authenticated, service_role;

notify pgrst, 'reload schema';
