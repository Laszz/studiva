-- T29 fix: reject detail when overview has no active quiz (JSON null quiz).

create or replace function public.student_quiz_detail(p_section_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare
  v_overview jsonb;
  v_quiz_id uuid;
  v_questions jsonb;
begin
  v_overview := public.student_quiz_overview(p_section_id);

  if coalesce((v_overview->>'locked')::boolean, true) then
    raise exception 'Selesaikan semua video modul terlebih dahulu';
  end if;
  if not coalesce((v_overview->>'has_active_quiz')::boolean, false)
    or v_overview->'quiz' = 'null'::jsonb then
    raise exception 'Kuis tidak ditemukan';
  end if;

  v_quiz_id := (v_overview->'quiz'->>'id')::uuid;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', qq.id,
    'question_text', qq.question_text,
    'order_index', qq.order_index,
    'options', coalesce((
      select jsonb_agg(jsonb_build_object('key', opt->>'key', 'text', opt->>'text') order by ord)
      from jsonb_array_elements(qq.options) with ordinality as t(opt, ord)
    ), '[]'::jsonb)
  ) order by qq.order_index, qq.created_at), '[]'::jsonb)
  into v_questions
  from public.quiz_questions qq
  where qq.quiz_id = v_quiz_id;

  return v_overview || jsonb_build_object('questions', v_questions);
end;
$$;

revoke all on function public.student_quiz_detail(uuid) from public, anon;
grant execute on function public.student_quiz_detail(uuid) to authenticated, service_role;
