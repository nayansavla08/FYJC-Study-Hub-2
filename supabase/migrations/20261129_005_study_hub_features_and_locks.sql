-- Phase 5 Feature & Lock Migration:
--   1. EVS Project (Instructions + File/PDF, Super Admin write / Approved Student view)
--   2. Examination Timetables (2nd Unit Test & Annual Exam PDFs, Super Admin write / Approved Student view)
--   3. Exam Portion per Subject (Instructions + File/PDF, Super Admin write / Approved Student view)
--   4. My Result enhancements (optional Result PDF attachment on test_results + Super Admin only write)
--   5. My Queries 100% private 1-to-1 with Super Admin only + reply notification tracking
--   6. Online MCQ Test one-attempt enforcement (mcq_test_attempts + Super Admin reset RPC)
--   7. Profile permanent one-save lock (profiles.phone, profiles.profile_locked + trigger + Super Admin unlock)
--
-- Reversible via 20261129_005_study_hub_features_and_locks.rollback.sql

begin;

-- ============================================================================
-- 1. EVS PROJECT TABLE & RLS (SUPER ADMIN WRITE, APPROVED STUDENT VIEW)
-- ============================================================================
create table if not exists public.evs_project_items (
  id uuid primary key default gen_random_uuid(),
  item_type text not null check (item_type in ('instruction', 'file')),
  title text not null,
  content text not null default '',
  file_path text,
  file_name text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.evs_project_items enable row level security;
revoke all on table public.evs_project_items from public, anon;
grant select, insert, update, delete on table public.evs_project_items to authenticated;

drop policy if exists "Super Admin manages EVS project" on public.evs_project_items;
create policy "Super Admin manages EVS project"
  on public.evs_project_items
  for all
  to authenticated
  using (public.is_registered_super_admin())
  with check (public.is_registered_super_admin());

drop policy if exists "Approved students view EVS project" on public.evs_project_items;
create policy "Approved students view EVS project"
  on public.evs_project_items
  for select
  to authenticated
  using (public.is_registered_super_admin() or public.is_approved_student());

-- ============================================================================
-- 2. EXAMINATION TIMETABLES TABLE & RLS
-- ============================================================================
create table if not exists public.examination_timetables (
  id uuid primary key default gen_random_uuid(),
  exam_type text not null check (exam_type in ('unit_test_2', 'annual_exam')),
  title text not null,
  notes text not null default '',
  file_path text not null,
  file_name text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.examination_timetables enable row level security;
revoke all on table public.examination_timetables from public, anon;
grant select, insert, update, delete on table public.examination_timetables to authenticated;

drop policy if exists "Super Admin manages examination timetables" on public.examination_timetables;
create policy "Super Admin manages examination timetables"
  on public.examination_timetables
  for all
  to authenticated
  using (public.is_registered_super_admin())
  with check (public.is_registered_super_admin());

drop policy if exists "Approved students view examination timetables" on public.examination_timetables;
create policy "Approved students view examination timetables"
  on public.examination_timetables
  for select
  to authenticated
  using (public.is_registered_super_admin() or public.is_approved_student());

-- ============================================================================
-- 3. EXAM PORTION TABLE & RLS (ALL 8 SUBJECTS)
-- ============================================================================
create table if not exists public.exam_portions (
  id uuid primary key default gen_random_uuid(),
  subject_id text not null,
  title text not null,
  instructions text not null default '',
  file_path text,
  file_name text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.exam_portions enable row level security;
revoke all on table public.exam_portions from public, anon;
grant select, insert, update, delete on table public.exam_portions to authenticated;

drop policy if exists "Super Admin manages exam portions" on public.exam_portions;
create policy "Super Admin manages exam portions"
  on public.exam_portions
  for all
  to authenticated
  using (public.is_registered_super_admin())
  with check (public.is_registered_super_admin());

drop policy if exists "Approved students view exam portions" on public.exam_portions;
create policy "Approved students view exam portions"
  on public.exam_portions
  for select
  to authenticated
  using (public.is_registered_super_admin() or public.is_approved_student());

-- ============================================================================
-- 4. MY RESULT & SUPER-ADMIN-ONLY WRITE HARDENING
-- ============================================================================
alter table public.test_results
  add column if not exists attachment_path text,
  add column if not exists attachment_name text;

drop policy if exists "Admins manage test results" on public.test_results;
create policy "Admins manage test results"
  on public.test_results
  for all
  to authenticated
  using (public.is_registered_super_admin())
  with check (public.is_registered_super_admin());

drop policy if exists "Admins manage mcq_tests" on public.mcq_tests;
create policy "Admins manage mcq_tests"
  on public.mcq_tests
  for all
  to authenticated
  using (public.is_registered_super_admin())
  with check (public.is_registered_super_admin());

-- ============================================================================
-- 5. MCQ ONE-ATTEMPT ENFORCEMENT & SUPER ADMIN ATTEMPT RESET
-- ============================================================================
create table if not exists public.mcq_test_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  subject_id text not null default '',
  test_key text not null,
  test_title text not null,
  marks_obtained integer not null check (marks_obtained >= 0),
  total_marks integer not null check (total_marks > 0 and marks_obtained <= total_marks),
  percent integer not null check (percent >= 0 and percent <= 100),
  question_results jsonb not null default '{}'::jsonb,
  submitted_at timestamptz not null default now(),
  constraint mcq_test_attempts_one_per_student unique (student_id, subject_id, test_key)
);

alter table public.mcq_test_attempts enable row level security;
revoke all on table public.mcq_test_attempts from public, anon;
grant select, delete on table public.mcq_test_attempts to authenticated;

drop policy if exists "Super Admin manages MCQ attempts" on public.mcq_test_attempts;
create policy "Super Admin manages MCQ attempts"
  on public.mcq_test_attempts
  for all
  to authenticated
  using (public.is_registered_super_admin())
  with check (public.is_registered_super_admin());

drop policy if exists "Approved students view own MCQ attempts" on public.mcq_test_attempts;
create policy "Approved students view own MCQ attempts"
  on public.mcq_test_attempts
  for select
  to authenticated
  using (student_id = auth.uid() and public.is_approved_student());

create or replace function public.submit_mcq_test(
  p_subject_id text,
  p_test_id text,
  p_answers jsonb default '{}'::jsonb,
  p_question_ids uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
  v_is_completed_approved_student boolean := false;
  v_answers jsonb := coalesce(p_answers, '{}'::jsonb);
  v_subject text := trim(coalesce(p_subject_id, ''));
  v_test_id text := trim(coalesce(p_test_id, ''));
  v_match_mode text := null;
  v_test_title text := null;
  v_resolved_test_name text := null;
  v_resolved_subject text := null;
  v_total integer := 0;
  v_correct integer := 0;
  v_percent integer := 0;
  v_question_results jsonb := '{}'::jsonb;
  v_row record;
  v_correct_idx integer;
  v_chosen_raw text;
  v_chosen_idx integer;
  v_is_correct boolean;
  v_norm_correct text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  v_is_admin := public.is_admin();

  select exists (
    select 1
    from public.profiles p
    where p.id = v_uid
      and lower(trim(coalesce(p.role, ''))) = 'student'
      and p.profile_completed = true
      and lower(trim(coalesce(p.approval_status, ''))) = 'approved'
  ) into v_is_completed_approved_student;

  if not v_is_admin and not v_is_completed_approved_student then
    raise exception 'Only approved students with completed profiles can submit MCQ tests';
  end if;

  if v_test_id = '' then
    raise exception 'Test identifier is required';
  end if;

  -- Enforce one-attempt-only for students before grading
  if not v_is_admin then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtext(v_uid::text || ':' || coalesce(nullif(v_subject, ''), 'General') || ':' || v_test_id)
    );

    if exists (
      select 1
      from public.mcq_test_attempts a
      where a.student_id = v_uid
        and a.subject_id = coalesce(nullif(v_subject, ''), 'General')
        and a.test_key = v_test_id
    ) then
      raise exception 'You have already attempted this MCQ test. Contact Super Admin to reset your attempt.';
    end if;
  end if;

  -- Authoritative server-side question set resolution (prevents dropping hard questions)
  if exists (
    select 1
    from public.mcq_tests m
    where m.test_group_id = v_test_id
      and (
        v_subject = ''
        or nullif(trim(coalesce(m.subject_id, '')), '') is null
        or trim(m.subject_id) = v_subject
      )
  ) then
    v_match_mode := 'group';
  elsif exists (
    select 1
    from public.mcq_tests m
    where nullif(trim(coalesce(m.test_group_id, '')), '') is null
      and m.test_title = v_test_id
      and (
        v_subject = ''
        or nullif(trim(coalesce(m.subject_id, '')), '') is null
        or trim(m.subject_id) = v_subject
      )
  ) then
    v_match_mode := 'title';
  elsif p_question_ids is not null and cardinality(p_question_ids) > 0 then
    v_match_mode := 'legacy_ids';
  else
    raise exception 'MCQ test not found';
  end if;

  for v_row in
    select
      m.id,
      m.test_title,
      m.option_a,
      m.option_b,
      m.option_c,
      m.option_d,
      m.correct_answer
    from public.mcq_tests m
    where (
      v_subject = ''
      or nullif(trim(coalesce(m.subject_id, '')), '') is null
      or trim(m.subject_id) = v_subject
    )
    and (
      (v_match_mode = 'group' and m.test_group_id = v_test_id)
      or (
        v_match_mode = 'title'
        and nullif(trim(coalesce(m.test_group_id, '')), '') is null
        and m.test_title = v_test_id
      )
      or (
        v_match_mode = 'legacy_ids'
        and m.id = any(p_question_ids)
        and nullif(trim(coalesce(m.test_group_id, '')), '') is null
        and nullif(trim(coalesce(m.test_title, '')), '') is null
      )
    )
    order by m.created_at desc, m.id asc
  loop
    v_total := v_total + 1;
    if v_test_title is null and nullif(trim(coalesce(v_row.test_title, '')), '') is not null then
      v_test_title := trim(v_row.test_title);
    end if;

    v_norm_correct := upper(trim(coalesce(v_row.correct_answer, '')));
    v_correct_idx := case
      when v_norm_correct in ('A', 'OPTION A', '0') then 0
      when v_norm_correct in ('B', 'OPTION B', '1') then 1
      when v_norm_correct in ('C', 'OPTION C', '2') then 2
      when v_norm_correct in ('D', 'OPTION D', '3') then 3
      when lower(trim(coalesce(v_row.option_a, ''))) = lower(trim(coalesce(v_row.correct_answer, ''))) then 0
      when lower(trim(coalesce(v_row.option_b, ''))) = lower(trim(coalesce(v_row.correct_answer, ''))) then 1
      when lower(trim(coalesce(v_row.option_c, ''))) = lower(trim(coalesce(v_row.correct_answer, ''))) then 2
      when lower(trim(coalesce(v_row.option_d, ''))) = lower(trim(coalesce(v_row.correct_answer, ''))) then 3
      else 0
    end;

    v_chosen_raw := upper(trim(coalesce(v_answers ->> v_row.id::text, '')));
    v_chosen_idx := case
      when v_chosen_raw in ('0', 'A') then 0
      when v_chosen_raw in ('1', 'B') then 1
      when v_chosen_raw in ('2', 'C') then 2
      when v_chosen_raw in ('3', 'D') then 3
      else null
    end;

    v_is_correct := (v_chosen_idx is not null and v_chosen_idx = v_correct_idx);
    if v_is_correct then
      v_correct := v_correct + 1;
    end if;

    v_question_results := v_question_results || jsonb_build_object(
      v_row.id::text,
      jsonb_build_object(
        'chosen_index', v_chosen_idx,
        'correct_index', v_correct_idx,
        'is_correct', v_is_correct
      )
    );
  end loop;

  if v_total = 0 then
    raise exception 'MCQ test questions not found';
  end if;

  v_percent := round((v_correct::numeric / v_total::numeric) * 100)::integer;
  v_resolved_test_name := coalesce(v_test_title, 'Online MCQ Test');
  v_resolved_subject := coalesce(nullif(v_subject, ''), 'General');

  if not v_is_admin then
    insert into public.mcq_test_attempts (
      student_id,
      subject_id,
      test_key,
      test_title,
      marks_obtained,
      total_marks,
      percent,
      question_results
    )
    values (
      v_uid,
      v_resolved_subject,
      v_test_id,
      v_resolved_test_name,
      v_correct,
      v_total,
      v_percent,
      v_question_results
    );

    insert into public.test_results (
      student_id,
      test_name,
      subject,
      marks_obtained,
      total_marks,
      test_date
    )
    values (
      v_uid,
      v_resolved_test_name,
      v_resolved_subject,
      v_correct,
      v_total,
      current_date
    );
  end if;

  return jsonb_build_object(
    'correct', v_correct,
    'total', v_total,
    'percent', v_percent,
    'duplicate_suppressed', false,
    'question_results', v_question_results
  );
end;
$$;

revoke all on function public.submit_mcq_test(text, text, jsonb, uuid[]) from public, anon;
grant execute on function public.submit_mcq_test(text, text, jsonb, uuid[]) to authenticated, service_role;

create or replace function public.get_student_mcq_attempts(
  p_subject_id text default null
)
returns table (
  id uuid,
  student_id uuid,
  student_name text,
  student_email text,
  subject_id text,
  test_key text,
  test_title text,
  marks_obtained integer,
  total_marks integer,
  percent integer,
  question_results jsonb,
  submitted_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_super_admin boolean := false;
  v_subject text := trim(coalesce(p_subject_id, ''));
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  v_is_super_admin := public.is_registered_super_admin();

  if not v_is_super_admin and not public.is_approved_student() then
    raise exception 'Only approved students or Super Admin can view test attempts';
  end if;

  return query
  select
    a.id,
    a.student_id,
    coalesce(
      nullif(trim(coalesce(p.first_name, '') || ' ' || coalesce(p.surname, '')), ''),
      nullif(trim(coalesce(p.email, '')), ''),
      'Student'
    ) as student_name,
    coalesce(p.email, '') as student_email,
    a.subject_id,
    a.test_key,
    a.test_title,
    a.marks_obtained,
    a.total_marks,
    a.percent,
    a.question_results,
    a.submitted_at
  from public.mcq_test_attempts a
  left join public.profiles p on p.id = a.student_id
  where
    (v_is_super_admin or a.student_id = v_uid)
    and (v_subject = '' or a.subject_id = v_subject)
  order by a.submitted_at desc;
end;
$$;

revoke all on function public.get_student_mcq_attempts(text) from public, anon;
grant execute on function public.get_student_mcq_attempts(text) to authenticated, service_role;

create or replace function public.reset_mcq_test_attempt(
  p_student_id uuid,
  p_subject_id text,
  p_test_key text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null or not public.is_registered_super_admin() then
    raise exception 'Only the Super Admin can reset student MCQ attempts';
  end if;

  delete from public.mcq_test_attempts
  where student_id = p_student_id
    and subject_id = coalesce(nullif(trim(coalesce(p_subject_id, '')), ''), 'General')
    and test_key = trim(coalesce(p_test_key, ''));

  return true;
end;
$$;

revoke all on function public.reset_mcq_test_attempt(uuid, text, text) from public, anon;
grant execute on function public.reset_mcq_test_attempt(uuid, text, text) to authenticated, service_role;

-- ============================================================================
-- 6. MY QUERIES: 100% PRIVATE 1-TO-1 WITH SUPER ADMIN ONLY + REPLY NOTIFICATION
-- ============================================================================
alter table public.student_queries
  add column if not exists reply_seen_at timestamptz;

drop policy if exists "Students view own queries" on public.student_queries;
create policy "Students view own queries"
  on public.student_queries
  for select
  to authenticated
  using (
    public.is_registered_super_admin()
    or (
      student_id = auth.uid()
      and exists (
        select 1
        from public.profiles p
        where p.id = auth.uid()
          and lower(trim(coalesce(p.role, ''))) = 'student'
          and p.profile_completed = true
          and lower(trim(coalesce(p.approval_status, ''))) = 'approved'
      )
    )
  );

drop policy if exists "Approved students send queries" on public.student_queries;
create policy "Approved students send queries"
  on public.student_queries
  for insert
  to authenticated
  with check (
    student_id = auth.uid()
    and coalesce(admin_reply, '') = ''
    and replied_at is null
    and reply_seen_at is null
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and lower(trim(coalesce(p.role, ''))) = 'student'
        and p.profile_completed = true
        and lower(trim(coalesce(p.approval_status, ''))) = 'approved'
    )
  );

drop policy if exists "Admins reply to queries" on public.student_queries;
create policy "Admins reply to queries"
  on public.student_queries
  for update
  to authenticated
  using (public.is_registered_super_admin())
  with check (public.is_registered_super_admin());

drop policy if exists "Admins manage queries" on public.student_queries;
create policy "Admins manage queries"
  on public.student_queries
  for delete
  to authenticated
  using (public.is_registered_super_admin());

create or replace function public.mark_query_reply_seen(
  p_query_id bigint
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.student_queries
  set reply_seen_at = coalesce(reply_seen_at, now())
  where id = p_query_id
    and student_id = auth.uid()
    and coalesce(admin_reply, '') <> '';

  return true;
end;
$$;

revoke all on function public.mark_query_reply_seen(bigint) from public, anon;
grant execute on function public.mark_query_reply_seen(bigint) to authenticated, service_role;

-- ============================================================================
-- 7. PROFILE PERMANENT ONE-SAVE LOCK + PHONE PERSISTENCE + SUPER ADMIN UNLOCK
-- ============================================================================
alter table public.profiles
  add column if not exists phone text default '',
  add column if not exists profile_locked boolean not null default false;

create or replace function public.protect_profile_sensitive_fields()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_jwt_role text := lower(trim(coalesce(auth.jwt() ->> 'role', '')));
  v_jwt_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_is_super_admin boolean := false;
  v_is_admin boolean := false;
begin
  -- Allow trusted internal triggers (e.g. handle_new_user) and SQL Editor / service_role
  if v_uid is null then
    if v_jwt_role in ('anon', 'authenticated') then
      raise exception 'Authenticated user context required';
    end if;
    return new;
  end if;

  v_is_super_admin := public.is_registered_super_admin();
  v_is_admin := public.is_admin();

  if tg_op = 'INSERT' then
    if not v_is_super_admin then
      if new.id is distinct from v_uid then
        raise exception 'Cannot create profile for another user';
      end if;

      if lower(trim(coalesce(new.role, 'student'))) <> 'student' then
        raise exception 'Self-registered profiles must have student role';
      end if;

      if lower(trim(coalesce(new.approval_status, 'pending'))) <> 'pending' then
        raise exception 'Self-registered profiles must start with pending approval_status';
      end if;

      if v_jwt_email <> '' and lower(trim(coalesce(new.email, ''))) <> v_jwt_email then
        raise exception 'Profile email must match authenticated account email';
      end if;

      new.role := 'student';
      new.approval_status := 'pending';
      new.profile_locked := false;
    end if;

    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id then
      raise exception 'Profile id cannot be modified';
    end if;

    if new.created_at is distinct from old.created_at then
      raise exception 'Profile created_at cannot be modified';
    end if;

    if new.email is distinct from old.email and not v_is_super_admin then
      raise exception 'Profile email cannot be modified';
    end if;

    if new.approval_status is distinct from old.approval_status then
      if not v_is_super_admin then
        if not v_is_admin then
          raise exception 'Students cannot modify approval_status';
        end if;
        raise exception 'Only the registered Super Admin can modify approval_status';
      end if;
    end if;

    if v_is_admin and not v_is_super_admin and old.id is distinct from v_uid then
      if lower(trim(coalesce(old.role, ''))) <> 'student' then
        raise exception 'Only the Super Admin can modify administrator accounts';
      end if;
    end if;

    -- Profile one-save permanent lock enforcement for non-Super-Admin callers
    if not v_is_super_admin then
      if new.profile_locked is distinct from old.profile_locked and new.profile_locked = false then
        raise exception 'Only the Super Admin can unlock a student profile';
      end if;

      if old.profile_locked = true then
        if new.first_name is distinct from old.first_name
           or new.surname is distinct from old.surname
           or new.division is distinct from old.division
           or new.phone is distinct from old.phone
           or new.roll_no is distinct from old.roll_no
           or new.profile_completed is distinct from old.profile_completed
           or new.profile_locked is distinct from old.profile_locked then
          raise exception 'Your profile is locked. Contact Super Admin to unlock it.';
        end if;
      elsif lower(trim(coalesce(old.role, ''))) = 'student'
            and old.id = v_uid
            and (
              new.division is distinct from old.division
              or new.phone is distinct from old.phone
              or new.profile_locked = true
            ) then
        -- First save by student permanently locks profile details
        new.profile_locked := true;
        new.profile_completed := true;
      end if;
    end if;

    return new;
  end if;

  return new;
end;
$$;

create or replace function public.unlock_student_profile(
  p_student_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null or not public.is_registered_super_admin() then
    raise exception 'Only the Super Admin can unlock student profiles';
  end if;

  update public.profiles
  set profile_locked = false,
      updated_at = now()
  where id = p_student_id
    and lower(trim(coalesce(role, ''))) = 'student';

  return found;
end;
$$;

revoke all on function public.unlock_student_profile(uuid) from public, anon;
grant execute on function public.unlock_student_profile(uuid) to authenticated, service_role;

create or replace function public.super_admin_update_student_profile(
  p_student_id uuid,
  p_division text,
  p_phone text,
  p_profile_locked boolean default false
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null or not public.is_registered_super_admin() then
    raise exception 'Only the Super Admin can update student profiles';
  end if;

  update public.profiles
  set division = trim(coalesce(p_division, '')),
      phone = trim(coalesce(p_phone, '')),
      profile_locked = coalesce(p_profile_locked, false),
      updated_at = now()
  where id = p_student_id
    and lower(trim(coalesce(role, ''))) = 'student';

  return found;
end;
$$;

revoke all on function public.super_admin_update_student_profile(uuid, text, text, boolean) from public, anon;
grant execute on function public.super_admin_update_student_profile(uuid, text, text, boolean) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
