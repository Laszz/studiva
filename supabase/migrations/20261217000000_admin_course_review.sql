create or replace function public.guard_course_status()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if current_user = 'authenticated'
     and new.status is distinct from old.status then
    raise exception 'Status kursus hanya dapat diubah melalui alur pengajuan atau review';
  end if;
  return new;
end;
$function$;

create or replace function public.review_course(
  p_course_id uuid,
  p_decision public.moderation_decision,
  p_notes text
)
returns void
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  v_teacher uuid;
  v_title text;
  v_notes text;
  v_title_notif text;
  v_message text;
begin
  if not public.is_admin() then raise exception 'Akses ditolak'; end if;

  v_notes := nullif(btrim(coalesce(p_notes, '')), '');
  if p_decision <> 'approved' and v_notes is null then
    raise exception 'Catatan wajib diisi untuk penolakan atau permintaan revisi';
  end if;

  select teacher_id, title into v_teacher, v_title
  from public.courses where id = p_course_id and status = 'pending_review';
  if v_teacher is null then
    if not exists (select 1 from public.courses where id = p_course_id) then
      raise exception 'Kursus tidak ditemukan';
    end if;
    raise exception 'Kursus tidak dalam antrean review';
  end if;

  update public.courses
  set status = case p_decision
                 when 'approved' then 'published'::public.course_status
                 when 'rejected' then 'rejected'::public.course_status
                 else 'changes_requested'::public.course_status
               end,
      published_at = case when p_decision = 'approved' then now() else published_at end
  where id = p_course_id;

  insert into public.course_moderation_logs (course_id, reviewer_id, decision, notes)
  values (p_course_id, auth.uid(), p_decision, v_notes);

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
  if v_notes is not null then
    v_message := v_message || ' Catatan Admin: ' || v_notes;
  end if;

  insert into public.notifications (user_id, course_id, type, title, message)
  values (v_teacher, p_course_id, 'course_review', v_title_notif, v_message);

  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'review_course', 'course', p_course_id,
    jsonb_build_object('decision', p_decision, 'notes', v_notes));
end;
$function$;

revoke execute on function public.review_course(uuid, public.moderation_decision, text) from public, anon;
grant execute on function public.review_course(uuid, public.moderation_decision, text) to authenticated;
