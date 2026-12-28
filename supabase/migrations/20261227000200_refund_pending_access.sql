-- T37 — refund pending belum mencabut akses langganan.
create or replace function public.has_course_access(p_course_id uuid)
returns boolean language sql stable security definer set search_path = public, auth as $$
  select
    exists (
      select 1
      from public.enrollments e
      where e.user_id = auth.uid()
        and e.course_id = p_course_id
        and e.revoked_at is null
        and e.access_source = 'lifetime'::public.access_source
    )
    or exists (
      select 1
      from public.courses c
      join public.subscriptions s
        on s.user_id = auth.uid()
       and s.status in ('active'::public.subscription_status, 'refund_pending'::public.subscription_status)
       and s.expires_at > now()
      where c.id = p_course_id
        and c.status = 'published'
        and c.access_type = 'subscription'::public.access_type
    );
$$;
