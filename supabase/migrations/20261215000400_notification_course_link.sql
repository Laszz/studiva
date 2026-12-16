alter table public.notifications
  add column course_id uuid references public.courses (id) on delete set null;

create or replace function public.submit_course_for_review(p_course_id uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
declare
  v_teacher uuid;
  v_title text;
begin
  update public.courses
  set status = 'pending_review'
  where id = p_course_id
    and teacher_id = auth.uid()
    and status in ('draft', 'changes_requested', 'rejected')
  returning teacher_id, title into v_teacher, v_title;

  if v_teacher is null then
    if not exists (
      select 1 from public.courses where id = p_course_id and teacher_id = auth.uid()
    ) then
      raise exception 'Akses ditolak';
    end if;
    return;
  end if;

  insert into public.notifications (user_id, course_id, type, title, message)
  values (v_teacher, p_course_id, 'course_submitted', 'Kursus diajukan untuk review',
    v_title || ' masuk antrean review Admin.');
end;
$$;

create or replace function public.review_course(
  p_course_id uuid,
  p_decision public.moderation_decision,
  p_notes text
) returns void language plpgsql security definer set search_path = public, auth as $$
declare
  v_teacher uuid;
  v_title text;
  v_title_notif text;
  v_message text;
begin
  if not public.is_admin() then raise exception 'Akses ditolak'; end if;

  select teacher_id, title into v_teacher, v_title
  from public.courses where id = p_course_id;
  if v_teacher is null then raise exception 'Kursus tidak ditemukan'; end if;

  update public.courses
  set status = case p_decision
                 when 'approved' then 'published'::public.course_status
                 when 'rejected' then 'rejected'::public.course_status
                 else 'changes_requested'::public.course_status
               end,
      published_at = case when p_decision = 'approved' then now() else published_at end
  where id = p_course_id;

  insert into public.course_moderation_logs (course_id, reviewer_id, decision, notes)
  values (p_course_id, auth.uid(), p_decision, p_notes);

  v_title_notif := case p_decision
    when 'approved' then 'Kursus disetujui'
    when 'rejected' then 'Kursus ditolak'
    else 'Revisi kursus diminta'
  end;
  v_message := v_title || case p_decision
    when 'approved' then ' telah disetujui dan terbit di katalog.'
    when 'rejected' then ' ditolak.'
    else ' perlu diperbaiki.'
  end;
  if p_notes is not null and btrim(p_notes) <> '' then
    v_message := v_message || ' Catatan Admin: ' || p_notes;
  end if;

  insert into public.notifications (user_id, course_id, type, title, message)
  values (v_teacher, p_course_id, 'course_review', v_title_notif, v_message);
end;
$$;

create or replace function public.admin_set_course_inactive(
  p_course_id uuid,
  p_reason text
) returns void language plpgsql security definer set search_path = public, auth as $$
declare
  v_teacher uuid;
  v_title text;
begin
  if not public.is_admin() then raise exception 'Akses ditolak'; end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'Alasan wajib diisi';
  end if;

  update public.courses
  set status = 'inactive'
  where id = p_course_id and status = 'published'
  returning teacher_id, title into v_teacher, v_title;

  if v_teacher is null then
    raise exception 'Kursus terbit tidak ditemukan';
  end if;

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'course_deactivated', 'course', p_course_id,
    jsonb_build_object('reason', p_reason));

  insert into public.notifications (user_id, course_id, type, title, message)
  values (v_teacher, p_course_id, 'course_inactive', 'Kursus dinonaktifkan',
    v_title || ' dinonaktifkan Admin. Alasan: ' || p_reason);
end;
$$;
