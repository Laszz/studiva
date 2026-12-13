-- Studiva — skema awal, constraint, RLS, dan storage (T0)

-- ============================================================
-- ENUM
-- ============================================================
create type public.user_role as enum ('student', 'teacher', 'admin');
create type public.access_type as enum ('lifetime', 'subscription');
create type public.course_status as enum (
  'draft', 'pending_review', 'changes_requested', 'published', 'rejected', 'inactive'
);
create type public.moderation_decision as enum ('approved', 'rejected', 'changes_requested');
create type public.order_status as enum ('pending', 'paid', 'expired', 'failed', 'cancelled');
create type public.subscription_status as enum ('active', 'expired', 'cancelled');
create type public.payment_status as enum ('pending', 'paid', 'failed', 'expired');
create type public.payment_event_status as enum ('received', 'processed', 'failed');
create type public.access_source as enum ('lifetime', 'subscription');

-- ============================================================
-- TABEL
-- ============================================================
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  avatar_url text,
  role public.user_role not null default 'student',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.teacher_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  display_name text not null,
  bio text,
  expertise text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id),
  category_id uuid references public.categories (id),
  title text not null,
  slug text not null unique,
  description text,
  level text not null default 'beginner' check (level in ('beginner', 'intermediate', 'advanced')),
  access_type public.access_type not null default 'lifetime',
  price integer,
  thumbnail_path text,
  status public.course_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint courses_price_rule check (
    (access_type = 'lifetime' and price is not null and price > 0)
    or (access_type = 'subscription' and price is null)
  )
);

create table public.course_sections (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  title text not null,
  description text,
  order_index integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.course_sections (id) on delete cascade,
  title text not null,
  description text,
  video_provider text,
  video_asset_id text,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  order_index integer not null default 0,
  is_preview boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null unique references public.course_sections (id) on delete cascade,
  title text not null,
  passing_score integer not null default 70 check (passing_score between 0 and 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  question_text text not null,
  question_type text not null default 'single_choice' check (question_type = 'single_choice'),
  options jsonb not null default '[]'::jsonb,
  order_index integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.quiz_answer_keys (
  question_id uuid primary key references public.quiz_questions (id) on delete cascade,
  correct_option_key text not null,
  explanation text
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  price integer not null check (price >= 0),
  duration_days integer not null check (duration_days > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  course_id uuid not null references public.courses (id),
  amount integer not null check (amount >= 0),
  currency text not null default 'IDR',
  status public.order_status not null default 'pending',
  expires_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index orders_pending_unique
  on public.orders (user_id, course_id) where status = 'pending';

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  plan_id uuid not null references public.plans (id),
  status public.subscription_status not null default 'active',
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint subscriptions_period check (expires_at > started_at)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  order_id uuid references public.orders (id),
  subscription_id uuid references public.subscriptions (id),
  provider text not null default 'midtrans',
  external_id text,
  amount integer not null check (amount >= 0),
  currency text not null default 'IDR',
  status public.payment_status not null default 'pending',
  provider_status text,
  paid_at timestamptz,
  raw_notification_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payments_one_target check (
    (order_id is not null and subscription_id is null)
    or (order_id is null and subscription_id is not null)
  )
);
create unique index payments_external_unique
  on public.payments (provider, external_id) where external_id is not null;

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_key text not null,
  external_id text,
  payload_reference text,
  processed_at timestamptz,
  processing_status public.payment_event_status not null default 'received',
  created_at timestamptz not null default now(),
  unique (provider, event_key)
);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id),
  user_id uuid not null references public.profiles (id),
  score integer not null default 0 check (score between 0 and 100),
  passed boolean not null default false,
  submitted_at timestamptz not null default now()
);

create table public.quiz_attempt_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.quiz_attempts (id) on delete cascade,
  question_id uuid not null references public.quiz_questions (id),
  selected_option_key text,
  is_correct boolean not null default false
);

create table public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  lesson_id uuid not null references public.lessons (id),
  watched_seconds integer not null default 0 check (watched_seconds >= 0),
  is_completed boolean not null default false,
  last_position_seconds integer not null default 0 check (last_position_seconds >= 0),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, lesson_id)
);

create table public.course_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  course_id uuid not null references public.courses (id),
  progress_percent integer not null default 0 check (progress_percent between 0 and 100),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, course_id)
);

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  course_id uuid not null references public.courses (id),
  access_source public.access_source not null,
  order_id uuid references public.orders (id),
  subscription_id uuid references public.subscriptions (id),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (user_id, course_id)
);

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  course_id uuid not null references public.courses (id),
  certificate_number text not null unique,
  issued_at timestamptz not null default now(),
  file_path text,
  revoked_at timestamptz,
  unique (user_id, course_id)
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  course_id uuid not null references public.courses (id),
  rating integer not null check (rating between 1 and 5),
  comment text,
  is_visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, course_id)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  type text not null,
  title text not null,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.profiles (id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.course_moderation_logs (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id),
  reviewer_id uuid not null references public.profiles (id),
  decision public.moderation_decision not null,
  notes text,
  created_at timestamptz not null default now()
);

-- ============================================================
-- INDEX
-- ============================================================
create index courses_teacher_status_idx on public.courses (teacher_id, status);
create index courses_status_access_idx on public.courses (status, access_type);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index orders_user_created_idx on public.orders (user_id, created_at desc);
create index subscriptions_user_status_idx on public.subscriptions (user_id, status, expires_at);

-- ============================================================
-- FUNGSI BANTU (SECURITY DEFINER)
-- ============================================================
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public, auth as $$
  select coalesce(
    (select role = 'admin' and is_active from public.profiles where id = auth.uid()),
    false
  );
$$;

create or replace function public.has_course_access(p_course_id uuid)
returns boolean language sql stable security definer set search_path = public, auth as $$
  select exists (
    select 1 from public.enrollments e
    where e.user_id = auth.uid() and e.course_id = p_course_id and e.revoked_at is null
  );
$$;

create or replace function public.owns_course(p_course_id uuid)
returns boolean language sql stable security definer set search_path = public, auth as $$
  select exists (
    select 1 from public.courses c
    where c.id = p_course_id and c.teacher_id = auth.uid()
  );
$$;

-- ============================================================
-- TRIGGER updated_at
-- ============================================================
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'teacher_profiles', 'courses', 'course_sections', 'lessons',
    'quizzes', 'plans', 'orders', 'payments', 'reviews'
  ]
  loop
    execute format(
      'create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at();',
      t, t
    );
  end loop;
end;
$$;

-- ============================================================
-- TRIGGER: profil otomatis saat akun Auth dibuat
-- ============================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ============================================================
-- TRIGGER: lindungi kolom sensitif profiles
-- ============================================================
create or replace function public.guard_profile_sensitive()
returns trigger language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.role() = 'authenticated'
     and (new.role is distinct from old.role or new.is_active is distinct from old.is_active) then
    raise exception 'Kolom role/is_active hanya dapat diubah lewat fungsi administratif';
  end if;
  return new;
end;
$$;

create trigger profiles_guard_sensitive
before update on public.profiles
for each row execute function public.guard_profile_sensitive();

-- ============================================================
-- TRIGGER: hanya Admin yang boleh set status kursus final
-- ============================================================
create or replace function public.guard_course_status()
returns trigger language plpgsql security definer set search_path = public, auth as $$
declare
  v_role public.user_role;
begin
  if auth.role() <> 'authenticated' then
    return new;
  end if;
  if new.status is distinct from old.status
     and new.status in ('published', 'rejected', 'changes_requested', 'inactive') then
    select role into v_role from public.profiles where id = auth.uid();
    if v_role is distinct from 'admin' then
      raise exception 'Hanya Admin yang dapat mengubah status kursus ini';
    end if;
  end if;
  return new;
end;
$$;

create trigger courses_guard_status
before update on public.courses
for each row execute function public.guard_course_status();

-- ============================================================
-- RLS: aktifkan
-- ============================================================
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'teacher_profiles', 'categories', 'courses', 'course_sections',
    'lessons', 'quizzes', 'quiz_questions', 'quiz_answer_keys', 'plans', 'orders',
    'subscriptions', 'payments', 'payment_events', 'quiz_attempts',
    'quiz_attempt_answers', 'lesson_progress', 'course_progress', 'enrollments',
    'certificates', 'reviews', 'notifications', 'audit_logs', 'course_moderation_logs'
  ]
  loop
    execute format('alter table public.%I enable row level security;', t);
  end loop;
end;
$$;

-- ============================================================
-- POLICY
-- ============================================================
-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- teacher_profiles
create policy teacher_profiles_read on public.teacher_profiles for select using (true);
create policy teacher_profiles_write on public.teacher_profiles for all to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

-- categories
create policy categories_read on public.categories for select using (is_active or public.is_admin());
create policy categories_admin on public.categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- plans
create policy plans_read on public.plans for select using (is_active or public.is_admin());
create policy plans_admin on public.plans for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- courses
create policy courses_read on public.courses for select
  using (status = 'published' or teacher_id = auth.uid() or public.is_admin());
create policy courses_teacher_insert on public.courses for insert to authenticated
  with check (
    teacher_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'teacher')
  );
create policy courses_teacher_update on public.courses for update to authenticated
  using (teacher_id = auth.uid() or public.is_admin())
  with check (teacher_id = auth.uid() or public.is_admin());
create policy courses_admin_delete on public.courses for delete to authenticated
  using (public.is_admin());

-- course_sections
create policy sections_read on public.course_sections for select using (
  exists (
    select 1 from public.courses c
    where c.id = course_id
      and (c.status = 'published' or c.teacher_id = auth.uid() or public.is_admin())
  )
);
create policy sections_write on public.course_sections for all to authenticated
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_id and (c.teacher_id = auth.uid() or public.is_admin())
    )
  )
  with check (
    exists (
      select 1 from public.courses c
      where c.id = course_id and (c.teacher_id = auth.uid() or public.is_admin())
    )
  );

-- lessons
create policy lessons_read on public.lessons for select using (
  exists (
    select 1 from public.course_sections s
    join public.courses c on c.id = s.course_id
    where s.id = section_id
      and (
        c.teacher_id = auth.uid() or public.is_admin()
        or (c.status = 'published' and (lessons.is_preview or public.has_course_access(c.id)))
      )
  )
);
create policy lessons_write on public.lessons for all to authenticated
  using (
    exists (
      select 1 from public.course_sections s
      join public.courses c on c.id = s.course_id
      where s.id = section_id and (c.teacher_id = auth.uid() or public.is_admin())
    )
  )
  with check (
    exists (
      select 1 from public.course_sections s
      join public.courses c on c.id = s.course_id
      where s.id = section_id and (c.teacher_id = auth.uid() or public.is_admin())
    )
  );

-- quizzes
create policy quizzes_read on public.quizzes for select using (
  exists (
    select 1 from public.course_sections s
    join public.courses c on c.id = s.course_id
    where s.id = section_id
      and (c.teacher_id = auth.uid() or public.is_admin() or public.has_course_access(c.id))
  )
);
create policy quizzes_write on public.quizzes for all to authenticated
  using (
    exists (
      select 1 from public.course_sections s
      join public.courses c on c.id = s.course_id
      where s.id = section_id and (c.teacher_id = auth.uid() or public.is_admin())
    )
  )
  with check (
    exists (
      select 1 from public.course_sections s
      join public.courses c on c.id = s.course_id
      where s.id = section_id and (c.teacher_id = auth.uid() or public.is_admin())
    )
  );

-- quiz_questions
create policy questions_read on public.quiz_questions for select using (
  exists (
    select 1 from public.quizzes q
    join public.course_sections s on s.id = q.section_id
    join public.courses c on c.id = s.course_id
    where q.id = quiz_id
      and (c.teacher_id = auth.uid() or public.is_admin() or public.has_course_access(c.id))
  )
);
create policy questions_write on public.quiz_questions for all to authenticated
  using (
    exists (
      select 1 from public.quizzes q
      join public.course_sections s on s.id = q.section_id
      join public.courses c on c.id = s.course_id
      where q.id = quiz_id and (c.teacher_id = auth.uid() or public.is_admin())
    )
  )
  with check (
    exists (
      select 1 from public.quizzes q
      join public.course_sections s on s.id = q.section_id
      join public.courses c on c.id = s.course_id
      where q.id = quiz_id and (c.teacher_id = auth.uid() or public.is_admin())
    )
  );

-- quiz_answer_keys: tanpa policy (deny), akses hanya via fungsi tepercaya

-- orders / subscriptions / payments
create policy orders_read on public.orders for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy subscriptions_read on public.subscriptions for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy payments_read on public.payments for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy payment_events_read on public.payment_events for select to authenticated
  using (public.is_admin());

-- quiz attempts
create policy attempts_read on public.quiz_attempts for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy attempt_answers_read on public.quiz_attempt_answers for select to authenticated
  using (
    exists (
      select 1 from public.quiz_attempts a
      where a.id = attempt_id and (a.user_id = auth.uid() or public.is_admin())
    )
  );

-- progress
create policy lesson_progress_read on public.lesson_progress for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy course_progress_read on public.course_progress for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- enrollments / certificates
create policy enrollments_read on public.enrollments for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy certificates_read on public.certificates for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- reviews
create policy reviews_read on public.reviews for select
  using (is_visible or user_id = auth.uid() or public.is_admin());
create policy reviews_insert on public.reviews for insert to authenticated
  with check (user_id = auth.uid() and public.has_course_access(course_id));
create policy reviews_update on public.reviews for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy reviews_delete on public.reviews for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- notifications
create policy notifications_read on public.notifications for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy notifications_update_read on public.notifications for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- audit_logs / course_moderation_logs
create policy audit_logs_read on public.audit_logs for select to authenticated
  using (public.is_admin());
create policy moderation_logs_read on public.course_moderation_logs for select to authenticated
  using (public.is_admin() or public.owns_course(course_id));

-- ============================================================
-- HAK KOLOM & SERVER-WRITE ONLY
-- ============================================================
revoke update on public.profiles from anon, authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;

revoke all on public.quiz_answer_keys from anon, authenticated;

revoke insert, update, delete on public.lesson_progress from anon, authenticated;
revoke insert, update, delete on public.course_progress from anon, authenticated;
revoke insert, update, delete on public.quiz_attempts from anon, authenticated;
revoke insert, update, delete on public.quiz_attempt_answers from anon, authenticated;
revoke insert, update, delete on public.enrollments from anon, authenticated;
revoke insert, update, delete on public.orders from anon, authenticated;
revoke insert, update, delete on public.payments from anon, authenticated;
revoke insert, update, delete on public.subscriptions from anon, authenticated;
revoke insert, update, delete on public.payment_events from anon, authenticated;
revoke insert, update, delete on public.certificates from anon, authenticated;
revoke insert, update, delete on public.notifications from anon, authenticated;
revoke insert, update, delete on public.audit_logs from anon, authenticated;
revoke insert, update, delete on public.course_moderation_logs from anon, authenticated;

grant update (read_at) on public.notifications to authenticated;

-- ============================================================
-- STORAGE
-- ============================================================
insert into storage.buckets (id, name, public)
values
  ('avatars', 'avatars', true),
  ('course-thumbnails', 'course-thumbnails', true),
  ('certificates', 'certificates', false),
  ('course-videos', 'course-videos', false)
on conflict (id) do nothing;

create policy storage_public_read on storage.objects for select
  using (bucket_id in ('avatars', 'course-thumbnails'));

create policy storage_avatar_write on storage.objects for all to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
