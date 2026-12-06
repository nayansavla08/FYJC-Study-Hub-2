-- Complete Idempotent Live Repair & Feature Activation Migration
-- Safe to run directly on Phase 3 OR Phase 4/5 live databases.
-- Reversible via 20261130_006_complete_live_repair.rollback.sql
--
-- Fixes & Activates:
--   PROBLEM 1: EVS Project + Storage bucket ('papers') + Examination + Exam Portions RLS/Schema
--   PROBLEM 2: My Results 3-Tab Restructure (student_subject_results + 3-edit lock + result_admin_instructions + test_results)
--   PROBLEM 3: Online MCQ Test (all 8 subjects, is_active toggle, Admin edit RPC, safe student fetch, 1-attempt enforcement, starter seeds)
--   PROBLEM 4: My Queries 100% private 1-to-1 with Super Admin + Sent / Seen / Replied statuses
--   PROBLEM 5: Holiday List RLS cleanup & Jan-Dec full holiday restoration

begin;

-- ============================================================================
-- 0. STORAGE BUCKET ('papers') & POLICIES (EVS, EXAMS, PORTION, RESULTS, SUBJECT PDFS)
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('papers', 'papers', true)
on conflict (id) do update
  set public = true;

drop policy if exists "Approved students and admins read papers" on storage.objects;
create policy "Approved students and admins read papers"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'papers'
    and (public.is_admin() or public.is_approved_student())
  );

drop policy if exists "Admins upload papers" on storage.objects;
create policy "Admins upload papers"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'papers'
    and public.is_admin()
  );

drop policy if exists "Admins update papers" on storage.objects;
create policy "Admins update papers"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'papers'
    and public.is_admin()
  )
  with check (
    bucket_id = 'papers'
    and public.is_admin()
  );

drop policy if exists "Admins delete papers" on storage.objects;
create policy "Admins delete papers"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'papers'
    and public.is_admin()
  );

-- ============================================================================
-- 1. PROBLEM 1: EVS PROJECT, EXAMINATION TIMETABLES & EXAM PORTIONS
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
drop policy if exists "Admins manage EVS project" on public.evs_project_items;
create policy "Admins manage EVS project"
  on public.evs_project_items
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Approved students view EVS project" on public.evs_project_items;
create policy "Approved students view EVS project"
  on public.evs_project_items
  for select
  to authenticated
  using (public.is_admin() or public.is_approved_student());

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
drop policy if exists "Admins manage examination timetables" on public.examination_timetables;
create policy "Admins manage examination timetables"
  on public.examination_timetables
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Approved students view examination timetables" on public.examination_timetables;
create policy "Approved students view examination timetables"
  on public.examination_timetables
  for select
  to authenticated
  using (public.is_admin() or public.is_approved_student());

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
drop policy if exists "Admins manage exam portions" on public.exam_portions;
create policy "Admins manage exam portions"
  on public.exam_portions
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Approved students view exam portions" on public.exam_portions;
create policy "Approved students view exam portions"
  on public.exam_portions
  for select
  to authenticated
  using (public.is_admin() or public.is_approved_student());

-- ============================================================================
-- 2. PROBLEM 2: MY RESULTS RESTRUCTURE (TAB 1, TAB 2, TAB 3)
-- ============================================================================
create table if not exists public.student_subject_results (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  subject_name text not null check (
    subject_name in ('English', 'Economics', 'OCM', 'B.K.', 'SP', 'I.T.')
  ),
  internal_marks integer not null default 15 check (internal_marks >= 0 and internal_marks <= 20),
  ut1_marks integer check (ut1_marks is null or (ut1_marks >= 0 and ut1_marks <= 100)),
  terminal_marks integer check (terminal_marks is null or (terminal_marks >= 0 and terminal_marks <= 100)),
  ut2_marks integer check (ut2_marks is null or (ut2_marks >= 0 and ut2_marks <= 100)),
  annual_marks integer check (annual_marks is null or (annual_marks >= 0 and annual_marks <= 100)),
  edits_used integer not null default 0 check (edits_used >= 0 and edits_used <= 3),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint student_subject_results_unique unique (student_id, subject_name)
);

alter table public.student_subject_results enable row level security;
revoke all on table public.student_subject_results from public, anon;
grant select, insert, update, delete on table public.student_subject_results to authenticated;

drop policy if exists "Super Admin manages all student subject results" on public.student_subject_results;
create policy "Super Admin manages all student subject results"
  on public.student_subject_results
  for all
  to authenticated
  using (public.is_registered_super_admin())
  with check (public.is_registered_super_admin());

drop policy if exists "Approved students view own subject results" on public.student_subject_results;
create policy "Approved students view own subject results"
  on public.student_subject_results
  for select
  to authenticated
  using (student_id = auth.uid() and public.is_approved_student());

-- Secure RPC for students to save ONLY UT1 + Terminal with strict 3-edit cap
create or replace function public.save_student_subject_results(
  p_rows jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_approved_student boolean := false;
  v_current_edits integer := 0;
  v_next_edits integer := 0;
  v_item jsonb;
  v_subject text;
  v_ut1 integer;
  v_terminal integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select exists (
    select 1
    from public.profiles p
    where p.id = v_uid
      and lower(trim(coalesce(p.role, ''))) = 'student'
      and lower(trim(coalesce(p.approval_status, ''))) = 'approved'
  ) into v_is_approved_student;

  if not v_is_approved_student then
    raise exception 'Only approved students can update their result';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('ssr:' || v_uid::text));

  select coalesce(max(r.edits_used), 0)
  into v_current_edits
  from public.student_subject_results r
  where r.student_id = v_uid;

  if v_current_edits >= 3 then
    raise exception 'You have used all 3 edit chances. Please contact Admin for further changes.';
  end if;

  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Invalid subject marks payload';
  end if;

  v_next_edits := least(3, v_current_edits + 1);

  for v_item in select * from jsonb_array_elements(p_rows)
  loop
    v_subject := trim(coalesce(v_item ->> 'subject_name', ''));
    if v_subject not in ('English', 'Economics', 'OCM', 'B.K.', 'SP', 'I.T.') then
      continue;
    end if;

    v_ut1 := case
      when nullif(trim(coalesce(v_item ->> 'ut1_marks', '')), '') is null then null
      else (v_item ->> 'ut1_marks')::integer
    end;

    v_terminal := case
      when nullif(trim(coalesce(v_item ->> 'terminal_marks', '')), '') is null then null
      else (v_item ->> 'terminal_marks')::integer
    end;

    if (v_ut1 is not null and (v_ut1 < 0 or v_ut1 > 100))
       or (v_terminal is not null and (v_terminal < 0 or v_terminal > 100)) then
      raise exception 'Marks must be between 0 and 100';
    end if;

    insert into public.student_subject_results (
      student_id,
      subject_name,
      internal_marks,
      ut1_marks,
      terminal_marks,
      edits_used,
      updated_at
    )
    values (
      v_uid,
      v_subject,
      15,
      v_ut1,
      v_terminal,
      v_next_edits,
      now()
    )
    on conflict (student_id, subject_name) do update
      set ut1_marks = excluded.ut1_marks,
          terminal_marks = excluded.terminal_marks,
          edits_used = v_next_edits,
          updated_at = now();
  end loop;

  update public.student_subject_results
  set edits_used = v_next_edits,
      updated_at = now()
  where student_id = v_uid;

  return jsonb_build_object('ok', true, 'edits_used', v_next_edits);
end;
$$;

revoke all on function public.save_student_subject_results(jsonb) from public, anon;
grant execute on function public.save_student_subject_results(jsonb) to authenticated, service_role;

-- Super Admin (Nayan Sanwala) reset 3-edit chance RPC
create or replace function public.reset_student_result_edits(
  p_student_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null or not public.is_registered_super_admin() then
    raise exception 'Only Super Admin Nayan Sanwala can reset result edits';
  end if;

  update public.student_subject_results
  set edits_used = 0,
      updated_at = now()
  where student_id = p_student_id;

  return true;
end;
$$;

revoke all on function public.reset_student_result_edits(uuid) from public, anon;
grant execute on function public.reset_student_result_edits(uuid) to authenticated, service_role;

-- Super Admin frozen marks update RPC (Internal, UT2, Annual)
create or replace function public.super_admin_update_student_subject_results(
  p_student_id uuid,
  p_rows jsonb
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_item jsonb;
  v_subject text;
  v_internal integer;
  v_ut1 integer;
  v_terminal integer;
  v_ut2 integer;
  v_annual integer;
  v_existing_edits integer := 0;
begin
  if auth.uid() is null or not public.is_registered_super_admin() then
    raise exception 'Only Super Admin Nayan Sanwala can update frozen result marks';
  end if;

  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Invalid subject marks payload';
  end if;

  select coalesce(max(edits_used), 0)
  into v_existing_edits
  from public.student_subject_results
  where student_id = p_student_id;

  for v_item in select * from jsonb_array_elements(p_rows)
  loop
    v_subject := trim(coalesce(v_item ->> 'subject_name', ''));
    if v_subject not in ('English', 'Economics', 'OCM', 'B.K.', 'SP', 'I.T.') then
      continue;
    end if;

    v_internal := coalesce(
      nullif(trim(coalesce(v_item ->> 'internal_marks', '')), '')::integer,
      15
    );
    v_ut1 := nullif(trim(coalesce(v_item ->> 'ut1_marks', '')), '')::integer;
    v_terminal := nullif(trim(coalesce(v_item ->> 'terminal_marks', '')), '')::integer;
    v_ut2 := nullif(trim(coalesce(v_item ->> 'ut2_marks', '')), '')::integer;
    v_annual := nullif(trim(coalesce(v_item ->> 'annual_marks', '')), '')::integer;

    insert into public.student_subject_results (
      student_id,
      subject_name,
      internal_marks,
      ut1_marks,
      terminal_marks,
      ut2_marks,
      annual_marks,
      edits_used,
      updated_at
    )
    values (
      p_student_id,
      v_subject,
      v_internal,
      v_ut1,
      v_terminal,
      v_ut2,
      v_annual,
      v_existing_edits,
      now()
    )
    on conflict (student_id, subject_name) do update
      set internal_marks = excluded.internal_marks,
          ut1_marks = excluded.ut1_marks,
          terminal_marks = excluded.terminal_marks,
          ut2_marks = excluded.ut2_marks,
          annual_marks = excluded.annual_marks,
          updated_at = now();
  end loop;

  return true;
end;
$$;

revoke all on function public.super_admin_update_student_subject_results(uuid, jsonb) from public, anon;
grant execute on function public.super_admin_update_student_subject_results(uuid, jsonb) to authenticated, service_role;

-- Tab 2: Admin Instructions for My Results
create table if not exists public.result_admin_instructions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.result_admin_instructions enable row level security;
revoke all on table public.result_admin_instructions from public, anon;
grant select, insert, update, delete on table public.result_admin_instructions to authenticated;

drop policy if exists "Admins manage result instructions" on public.result_admin_instructions;
create policy "Admins manage result instructions"
  on public.result_admin_instructions
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Approved students view result instructions" on public.result_admin_instructions;
create policy "Approved students view result instructions"
  on public.result_admin_instructions
  for select
  to authenticated
  using (public.is_admin() or public.is_approved_student());

-- Tab 3: test_results optional attachment columns & constraints
alter table public.test_results
  add column if not exists attachment_path text,
  add column if not exists attachment_name text;

revoke all on table public.test_results from public, anon;
grant select, insert, update, delete on table public.test_results to authenticated;

drop policy if exists "Admins manage test results" on public.test_results;
create policy "Admins manage test results"
  on public.test_results
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Approved students view own test results" on public.test_results;
create policy "Approved students view own test results"
  on public.test_results
  for select
  to authenticated
  using (student_id = auth.uid() and public.is_approved_student());

alter table public.test_results
  drop constraint if exists test_results_marks_non_negative,
  drop constraint if exists test_results_total_positive,
  drop constraint if exists test_results_marks_within_total;
alter table public.test_results
  add constraint test_results_marks_non_negative check (marks_obtained >= 0),
  add constraint test_results_total_positive check (total_marks > 0),
  add constraint test_results_marks_within_total check (marks_obtained <= total_marks);

-- ============================================================================
-- 3. PROBLEM 3: ONLINE MCQ TESTS (ALL 8 SUBJECTS + EDIT/TOGGLE + 1-ATTEMPT)
-- ============================================================================
alter table public.mcq_tests
  add column if not exists subject_id text,
  add column if not exists test_group_id text,
  add column if not exists test_title text,
  add column if not exists time_limit_minutes integer default 15,
  add column if not exists is_active boolean not null default true;

alter table public.mcq_tests enable row level security;
revoke all on table public.mcq_tests from public, anon;
grant select, insert, update, delete on table public.mcq_tests to authenticated;

drop policy if exists "Approved students and admins can read mcq_tests" on public.mcq_tests;
drop policy if exists "Admins manage mcq_tests" on public.mcq_tests;
create policy "Admins manage mcq_tests"
  on public.mcq_tests
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

alter table public.mcq_tests
  drop constraint if exists mcq_tests_time_limit_positive;
alter table public.mcq_tests
  add constraint mcq_tests_time_limit_positive
  check (time_limit_minutes is null or time_limit_minutes > 0);

create or replace function public.normalize_subject_key(p_subject_id text)
returns text
language sql
immutable
as $$
  select case lower(trim(coalesce(p_subject_id, '')))
    when 'book-keeping' then 'book-keeping'
    when 'book keeping' then 'book-keeping'
    when 'bk' then 'book-keeping'
    when 'b.k.' then 'book-keeping'
    when 'b.k' then 'book-keeping'
    when 'book keeping & accountancy' then 'book-keeping'
    when 'economics' then 'economics'
    when 'eco' then 'economics'
    when 'ocm' then 'ocm'
    when 'organisation of commerce & management' then 'ocm'
    when 'sp' then 'sp'
    when 's.p.' then 'sp'
    when 'secretarial practice' then 'sp'
    when 'mathematics' then 'mathematics'
    when 'maths' then 'mathematics'
    when 'math' then 'mathematics'
    when 'english' then 'english'
    when 'eng' then 'english'
    when 'it' then 'it'
    when 'i.t.' then 'it'
    when 'i.t' then 'it'
    when 'information technology' then 'it'
    when 'physical-education' then 'physical-education'
    when 'physical education' then 'physical-education'
    when 'pe' then 'physical-education'
    when 'p.e.' then 'physical-education'
    else lower(trim(coalesce(p_subject_id, '')))
  end;
$$;

drop function if exists public.get_student_mcq_tests(text);
create or replace function public.get_student_mcq_tests(
  p_subject_id text default null
)
returns table (
  id uuid,
  subject_id text,
  test_group_id text,
  test_title text,
  time_limit_minutes integer,
  question text,
  option_a text,
  option_b text,
  option_c text,
  option_d text,
  is_active boolean,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_is_admin boolean := public.is_admin();
  v_norm_req text := public.normalize_subject_key(p_subject_id);
begin
  if auth.uid() is null
     or (not v_is_admin and not public.is_approved_student()) then
    raise exception 'Only approved students or administrators can access MCQ tests';
  end if;

  return query
  select
    m.id,
    m.subject_id,
    m.test_group_id,
    m.test_title,
    m.time_limit_minutes,
    m.question,
    m.option_a,
    m.option_b,
    m.option_c,
    m.option_d,
    coalesce(m.is_active, true) as is_active,
    m.created_at
  from public.mcq_tests m
  where
    (v_is_admin or coalesce(m.is_active, true) = true)
    and (
      v_norm_req = ''
      or nullif(trim(coalesce(m.subject_id, '')), '') is null
      or public.normalize_subject_key(m.subject_id) = v_norm_req
    )
  order by m.created_at desc, m.id asc;
end;
$$;

revoke all on function public.get_student_mcq_tests(text) from public, anon;
grant execute on function public.get_student_mcq_tests(text) to authenticated, service_role;

drop function if exists public.get_admin_mcq_tests(text);
create or replace function public.get_admin_mcq_tests(
  p_subject_id text default null
)
returns table (
  id uuid,
  subject_id text,
  test_group_id text,
  test_title text,
  time_limit_minutes integer,
  question text,
  option_a text,
  option_b text,
  option_c text,
  option_d text,
  correct_answer text,
  is_active boolean,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_norm_req text := public.normalize_subject_key(p_subject_id);
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only administrators can inspect MCQ answer keys';
  end if;

  return query
  select
    m.id,
    m.subject_id,
    m.test_group_id,
    m.test_title,
    m.time_limit_minutes,
    m.question,
    m.option_a,
    m.option_b,
    m.option_c,
    m.option_d,
    m.correct_answer,
    coalesce(m.is_active, true) as is_active,
    m.created_at
  from public.mcq_tests m
  where
    v_norm_req = ''
    or nullif(trim(coalesce(m.subject_id, '')), '') is null
    or public.normalize_subject_key(m.subject_id) = v_norm_req
  order by m.created_at desc, m.id asc;
end;
$$;

revoke all on function public.get_admin_mcq_tests(text) from public, anon;
grant execute on function public.get_admin_mcq_tests(text) to authenticated, service_role;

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
  v_subject text := public.normalize_subject_key(p_subject_id);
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

  if not v_is_admin then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtext(v_uid::text || ':' || coalesce(nullif(v_subject, ''), 'General') || ':' || v_test_id)
    );

    if exists (
      select 1
      from public.mcq_test_attempts a
      where a.student_id = v_uid
        and public.normalize_subject_key(a.subject_id) = coalesce(nullif(v_subject, ''), 'General')
        and a.test_key = v_test_id
    ) then
      raise exception 'You have already attempted this MCQ test. Contact Super Admin to reset your attempt.';
    end if;
  end if;

  if exists (
    select 1
    from public.mcq_tests m
    where m.test_group_id = v_test_id
      and (v_is_admin or coalesce(m.is_active, true) = true)
      and (
        v_subject = ''
        or nullif(trim(coalesce(m.subject_id, '')), '') is null
        or public.normalize_subject_key(m.subject_id) = v_subject
      )
  ) then
    v_match_mode := 'group';
  elsif exists (
    select 1
    from public.mcq_tests m
    where nullif(trim(coalesce(m.test_group_id, '')), '') is null
      and m.test_title = v_test_id
      and (v_is_admin or coalesce(m.is_active, true) = true)
      and (
        v_subject = ''
        or nullif(trim(coalesce(m.subject_id, '')), '') is null
        or public.normalize_subject_key(m.subject_id) = v_subject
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
    where (v_is_admin or coalesce(m.is_active, true) = true)
    and (
      v_subject = ''
      or nullif(trim(coalesce(m.subject_id, '')), '') is null
      or public.normalize_subject_key(m.subject_id) = v_subject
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
  v_subject text := public.normalize_subject_key(p_subject_id);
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
    and (v_subject = '' or public.normalize_subject_key(a.subject_id) = v_subject)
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
    and public.normalize_subject_key(subject_id) = coalesce(nullif(public.normalize_subject_key(p_subject_id), ''), 'general')
    and test_key = trim(coalesce(p_test_key, ''));

  return true;
end;
$$;

revoke all on function public.reset_mcq_test_attempt(uuid, text, text) from public, anon;
grant execute on function public.reset_mcq_test_attempt(uuid, text, text) to authenticated, service_role;

-- Starter Active MCQ Tests for All 8 Subjects (inserted ONLY if subject has no tests yet)
insert into public.mcq_tests (subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, correct_answer)
select v.subject_id, v.test_group_id, v.test_title, 15, true, v.question, v.option_a, v.option_b, v.option_c, v.option_d, v.correct_answer
from (
  values
    ('book-keeping', 'seed-bk-1', 'Book Keeping Starter Practice Test', 'Which side of a Ledger account records increases in Assets?', 'Credit side', 'Debit side', 'Balance sheet side', 'Trial side', 'B'),
    ('book-keeping', 'seed-bk-1', 'Book Keeping Starter Practice Test', 'What is the accounting equation?', 'Assets = Liabilities + Capital', 'Assets = Liabilities - Capital', 'Capital = Assets + Liabilities', 'Profit = Assets + Capital', 'A'),
    ('economics', 'seed-eco-1', 'Economics Starter Practice Test', 'Which branch of economics studies individual consumers and firms?', 'Macroeconomics', 'Microeconomics', 'Public Finance', 'International Trade', 'B'),
    ('economics', 'seed-eco-1', 'Economics Starter Practice Test', 'Who authored the book "Wealth of Nations" (1776)?', 'Alfred Marshall', 'Lionel Robbins', 'Adam Smith', 'J.M. Keynes', 'C'),
    ('ocm', 'seed-ocm-1', 'OCM Starter Practice Test', 'Which type of business ownership has a single owner with unlimited liability?', 'Joint Stock Company', 'Partnership', 'Sole Proprietorship', 'Co-operative Society', 'C'),
    ('ocm', 'seed-ocm-1', 'OCM Starter Practice Test', 'Trade carried on within the geographical boundaries of a country is called:', 'External Trade', 'Internal Trade', 'Entrepot Trade', 'Export Trade', 'B'),
    ('sp', 'seed-sp-1', 'Secretarial Practice Starter Test', 'Who appoints the Company Secretary in a Joint Stock Company?', 'Shareholders', 'Board of Directors', 'Registrar of Companies', 'Auditors', 'B'),
    ('sp', 'seed-sp-1', 'Secretarial Practice Starter Test', 'Which document defines the objectives and scope of a company?', 'Articles of Association', 'Prospectus', 'Memorandum of Association', 'Share Certificate', 'C'),
    ('mathematics', 'seed-math-1', 'Mathematics Starter Practice Test', 'What is the value of determinant |a b; c d|?', 'ad + bc', 'ac - bd', 'ad - bc', 'ab - cd', 'C'),
    ('mathematics', 'seed-math-1', 'Mathematics Starter Practice Test', 'If A = {1, 2, 3}, how many subsets does set A have?', '3', '6', '8', '9', 'C'),
    ('english', 'seed-eng-1', 'English Starter Practice Test', 'Choose the correct antonym for the word "Optimistic":', 'Hopeful', 'Pessimistic', 'Cheerful', 'Confident', 'B'),
    ('english', 'seed-eng-1', 'English Starter Practice Test', 'Identify the figure of speech: "The classroom was a zoo."', 'Simile', 'Metaphor', 'Alliteration', 'Oxymoron', 'B'),
    ('it', 'seed-it-1', 'Information Technology Starter Test', 'Which HTML tag is used to create the largest heading?', '<head>', '<h6>', '<h1>', '<header>', 'C'),
    ('it', 'seed-it-1', 'Information Technology Starter Test', 'In DBMS, what does SQL stand for?', 'Structured Query Language', 'Simple Question Logic', 'Standard Query Link', 'System Queue List', 'A'),
    ('physical-education', 'seed-pe-1', 'Physical Education Starter Test', 'Which component of fitness refers to the ability to stretch joints freely?', 'Muscular Strength', 'Flexibility', 'Agility', 'Reaction Time', 'B'),
    ('physical-education', 'seed-pe-1', 'Physical Education Starter Test', 'How many players are on a basketball court per team during play?', '5', '7', '9', '11', 'A')
) as v(subject_id, test_group_id, test_title, question, option_a, option_b, option_c, option_d, correct_answer)
where not exists (
  select 1
  from public.mcq_tests existing
  where public.normalize_subject_key(existing.subject_id) = v.subject_id
);

-- ============================================================================
-- 4. PROBLEM 4: MY QUERIES (100% PRIVATE 1-TO-1 + SENT / SEEN / REPLIED STATUS)
-- ============================================================================
alter table public.student_queries
  add column if not exists admin_seen_at timestamptz,
  add column if not exists reply_seen_at timestamptz;

do $$
declare
  v_is_identity text;
  v_default text;
begin
  select is_identity, column_default
  into v_is_identity, v_default
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'student_queries'
    and column_name = 'id';

  if coalesce(v_is_identity, 'NO') = 'NO' and v_default is null then
    create sequence if not exists public.student_queries_id_seq;
    perform setval(
      'public.student_queries_id_seq',
      coalesce((select max(id) from public.student_queries), 0) + 1,
      false
    );
    alter table public.student_queries
      alter column id set default nextval('public.student_queries_id_seq');
    alter sequence public.student_queries_id_seq owned by public.student_queries.id;
  end if;
end $$;

alter table public.student_queries enable row level security;
revoke all on table public.student_queries from public, anon;
grant select, insert, update, delete on table public.student_queries to authenticated;
grant usage, select on all sequences in schema public to authenticated;

drop policy if exists "Students view own queries" on public.student_queries;
create policy "Students view own queries"
  on public.student_queries
  for select
  to authenticated
  using (
    public.is_registered_super_admin()
    or (
      student_id = auth.uid()
      and public.is_approved_student()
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
    and admin_seen_at is null
    and reply_seen_at is null
    and public.is_approved_student()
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

create or replace function public.mark_query_admin_seen(
  p_query_id bigint
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null or not public.is_registered_super_admin() then
    raise exception 'Only Super Admin Nayan Sanwala can mark queries as seen';
  end if;

  update public.student_queries
  set admin_seen_at = coalesce(admin_seen_at, now())
  where id = p_query_id;

  return true;
end;
$$;

revoke all on function public.mark_query_admin_seen(bigint) from public, anon;
grant execute on function public.mark_query_admin_seen(bigint) to authenticated, service_role;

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
-- 5. PROBLEM 5: HOLIDAY LIST SYNC & FULL JANUARY TO DECEMBER RESTORATION
-- ============================================================================
alter table public.holidays enable row level security;
revoke all on table public.holidays from public, anon;
grant select, insert, update, delete on table public.holidays to authenticated;

drop policy if exists "Admins can delete holidays" on public.holidays;
drop policy if exists "Admins can insert holidays" on public.holidays;
drop policy if exists "Admins can update holidays" on public.holidays;
drop policy if exists "Approved students and admins can read holidays" on public.holidays;
drop policy if exists "Admins manage holidays" on public.holidays;

create policy "Admins manage holidays"
  on public.holidays
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Approved students and admins can read holidays"
  on public.holidays
  for select
  to authenticated
  using (public.is_admin() or public.is_approved_student());

-- Idempotently restore missing January to December holidays (preserving any custom admin rows)
insert into public.holidays (date, day, holiday_name, type)
select v.date, v.day, v.holiday_name, v.type
from (
  values
    ('26.01.2026', 'Monday', 'Republic Day', 'National'),
    ('19.02.2027', 'Friday', 'Shiv Jayanti', 'National'),
    ('06.03.2027', 'Saturday', 'Mahashivratri', 'Festival'),
    ('10.03.2027', 'Wednesday', 'Ramzan Eid', 'Festival'),
    ('23.03.2027', 'Tuesday', 'Dhulivandan', 'Festival'),
    ('26.03.2027', 'Friday', 'Good Friday', 'Festival'),
    ('07.04.2027', 'Wednesday', 'Gudi Padwa', 'Festival'),
    ('14.04.2027', 'Wednesday', 'Dr. Babasaheb Ambedkar Jayanti', 'National'),
    ('15.04.2027', 'Thursday', 'Shri Ram Navami', 'Festival'),
    ('01.05.2026', 'Friday', 'Maharashtra Day', 'National'),
    ('02.05.2027 to 14.06.2027', 'Saturday to Monday', 'Summer Vacation', 'Vacation'),
    ('17.07.2026', 'Friday', 'Ashadhi Ekadashi', 'Festival'),
    ('15.08.2026', 'Saturday', 'Independence Day', 'National'),
    ('28.08.2026', 'Friday', 'Raksha Bandhan', 'Festival'),
    ('14.09.2026', 'Monday', 'Ganesh Chaturthi', 'Festival'),
    ('25.09.2026', 'Friday', 'Anant Chaturdashi', 'Festival'),
    ('02.10.2026', 'Friday', 'Mahatma Gandhi Jayanti', 'National'),
    ('20.10.2026', 'Tuesday', 'Dussehra', 'Festival'),
    ('06.11.2026 to 20.11.2026', 'Friday to Friday', 'Diwali Vacation', 'Vacation'),
    ('24.11.2026', 'Tuesday', 'Guru Nanak Jayanti', 'Festival'),
    ('25.12.2026', 'Friday', 'Christmas', 'Festival')
) as v(date, day, holiday_name, type)
where not exists (
  select 1
  from public.holidays h
  where lower(trim(h.holiday_name)) = lower(trim(v.holiday_name))
    and trim(h.date) = trim(v.date)
);

-- ============================================================================
-- 6. PROFILE ONE-SAVE LOCK SUPPORT (Ensure phone/profile_locked columns exist)
-- ============================================================================
alter table public.profiles
  add column if not exists phone text default '',
  add column if not exists profile_locked boolean not null default false;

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

-- ============================================================================
-- 7. ENABLE REALTIME UPDATES ON HUB TABLES (SAFE IF ALREADY ADDED)
-- ============================================================================
do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'evs_project_items',
    'examination_timetables',
    'exam_portions',
    'student_subject_results',
    'result_admin_instructions',
    'test_results',
    'mcq_tests',
    'student_queries',
    'holidays'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    exception when others then
      null;
    end;
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';
