-- T32 - sertifikat siswa: kelayakan, satu sertifikat per kursus, terbit hanya lewat Edge Function
create or replace function public.issue_certificate(p_user_id uuid, p_course_id uuid)
returns uuid language plpgsql security definer set search_path = public, auth as $$
declare
  v_id uuid;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Akses ditolak';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = p_user_id and role = 'student' and is_active
  ) then
    raise exception 'Akses ditolak';
  end if;

  perform public.recompute_course_progress(p_user_id, p_course_id);

  if not exists (
    select 1 from public.course_progress
    where user_id = p_user_id and course_id = p_course_id
      and progress_percent = 100
      and completed_at is not null
  ) then
    raise exception 'Kursus belum selesai';
  end if;

  select id into v_id from public.certificates
  where user_id = p_user_id and course_id = p_course_id;
  if v_id is not null then return v_id; end if;

  insert into public.certificates (user_id, course_id, certificate_number)
  values (
    p_user_id, p_course_id,
    'STV-' || to_char(now(), 'YYYY') || '-' || upper(substr(md5(random()::text), 1, 8))
  )
  on conflict (user_id, course_id) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id from public.certificates
    where user_id = p_user_id and course_id = p_course_id;
  end if;

  return v_id;
end;
$$;

revoke all on function public.issue_certificate(uuid, uuid) from public, anon, authenticated;
grant execute on function public.issue_certificate(uuid, uuid) to service_role;

create or replace function public.student_certificate_overview()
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
  v_certificates jsonb := '[]'::jsonb;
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
      'id', cert.id,
      'certificate_number', cert.certificate_number,
      'issued_at', cert.issued_at,
      'course_id', cert.course_id,
      'course_title', cert.course_title,
      'course_slug', cert.course_slug,
      'teacher_name', cert.teacher_name
    ) order by cert.issued_at desc, cert.id desc
  ), '[]'::jsonb)
  into v_certificates
  from (
    select
      c.id,
      c.certificate_number,
      c.issued_at,
      c.course_id,
      co.title as course_title,
      co.slug as course_slug,
      coalesce(
        nullif(trim(tp.display_name), ''),
        nullif(trim(tpf.full_name), ''),
        'Guru Studiva'
      ) as teacher_name
    from public.certificates c
    join public.courses co on co.id = c.course_id
    left join public.teacher_profiles tp on tp.user_id = co.teacher_id
    left join public.profiles tpf on tpf.id = co.teacher_id
    where c.user_id = v_uid
      and c.revoked_at is null
  ) cert;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'course_id', x.id,
      'title', x.title,
      'slug', x.slug,
      'teacher_name', x.teacher_name,
      'progress_percent', x.progress_percent,
      'lessons_total', x.lessons_total,
      'lessons_completed', x.lessons_completed,
      'quizzes_total', x.quizzes_total,
      'quizzes_passed', x.quizzes_passed,
      'eligible', x.eligible,
      'has_certificate', x.has_certificate
    ) order by x.eligible desc, x.title, x.id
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
      ) as teacher_name,
      case
        when coalesce(lv.total, 0) = 0 then 0
        else round(lv.completed * 100.0 / lv.total)::int
      end as progress_percent,
      coalesce(lv.total, 0)::int as lessons_total,
      coalesce(lv.completed, 0)::int as lessons_completed,
      coalesce(qz.total, 0)::int as quizzes_total,
      coalesce(qz.passed, 0)::int as quizzes_passed,
      (
        coalesce(lv.total, 0) > 0
        and lv.completed = lv.total
        and coalesce(qz.passed, 0) = coalesce(qz.total, 0)
      ) as eligible,
      exists (
        select 1 from public.certificates c
        where c.user_id = v_uid
          and c.course_id = co.id
      ) as has_certificate
    from public.courses co
    left join public.teacher_profiles tp on tp.user_id = co.teacher_id
    left join public.profiles tpf on tpf.id = co.teacher_id
    left join lateral (
      select
        count(*) as total,
        count(*) filter (
          where exists (
            select 1 from public.lesson_progress lp
            where lp.user_id = v_uid
              and lp.lesson_id = l.id
              and lp.is_completed
          )
        ) as completed
      from public.lessons l
      join public.course_sections s on s.id = l.section_id
      where s.course_id = co.id
        and s.archived_at is null
        and l.archived_at is null
    ) lv on true
    left join lateral (
      select
        count(*) as total,
        count(*) filter (
          where exists (
            select 1 from public.quiz_attempts a
            where a.user_id = v_uid
              and a.quiz_id = q.id
              and a.passed
          )
        ) as passed
      from public.quizzes q
      join public.course_sections s on s.id = q.section_id
      where s.course_id = co.id
        and s.archived_at is null
        and q.is_active
    ) qz on true
    where co.status = 'published'
      and public.has_course_access(co.id)
  ) x;

  return jsonb_build_object(
    'certificates', v_certificates,
    'courses', v_courses
  );
end;
$$;

revoke all on function public.student_certificate_overview() from public, anon;
grant execute on function public.student_certificate_overview() to authenticated, service_role;
