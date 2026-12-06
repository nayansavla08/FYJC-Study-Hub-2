-- Phase 8 Migration: Complete Online MCQ Test Feature
-- Connects mcq_tests, mcq_questions, and mcq_results with safe RLS, explanations,
-- time-taken tracking, retake ("Try Again") support, and Admin Management RPCs.
-- Safe & Idempotent: Preserves all existing mcq_tests and test_results data.
-- Reversible via 20261130_008_online_mcq_complete.rollback.sql

begin;

-- ============================================================================
-- 1. ENSURE mcq_tests HAS ALL REQUIRED COLUMNS & SAFE RLS
-- ============================================================================
alter table public.mcq_tests
  add column if not exists subject_id text,
  add column if not exists test_group_id text,
  add column if not exists test_title text,
  add column if not exists time_limit_minutes integer default 15,
  add column if not exists is_active boolean not null default true,
  add column if not exists explanation text not null default '';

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

-- ============================================================================
-- 2. CREATE public.mcq_questions TABLE & BACKFILL FROM mcq_tests
-- ============================================================================
create table if not exists public.mcq_questions (
  id uuid primary key default gen_random_uuid(),
  test_group_id text not null,
  subject_id text not null,
  test_title text not null default 'Online MCQ Test',
  time_limit_minutes integer not null default 15 check (time_limit_minutes > 0),
  is_active boolean not null default true,
  question_order integer not null default 1,
  question_text text not null,
  option_a text not null,
  option_b text not null,
  option_c text not null,
  option_d text not null,
  correct_answer text not null check (upper(trim(correct_answer)) in ('A', 'B', 'C', 'D')),
  explanation text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mcq_questions_subject_group_idx
  on public.mcq_questions (subject_id, test_group_id, question_order);

alter table public.mcq_questions enable row level security;
revoke all on table public.mcq_questions from public, anon;
grant select, insert, update, delete on table public.mcq_questions to authenticated;

drop policy if exists "Admins manage mcq_questions" on public.mcq_questions;
create policy "Admins manage mcq_questions"
  on public.mcq_questions
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Backfill existing mcq_tests rows into mcq_questions (idempotent, preserves UUIDs)
insert into public.mcq_questions (
  id,
  test_group_id,
  subject_id,
  test_title,
  time_limit_minutes,
  is_active,
  question_order,
  question_text,
  option_a,
  option_b,
  option_c,
  option_d,
  correct_answer,
  explanation,
  created_at
)
select
  m.id,
  coalesce(nullif(trim(coalesce(m.test_group_id, '')), ''), nullif(trim(coalesce(m.test_title, '')), ''), 'test-' || m.id::text),
  coalesce(nullif(public.normalize_subject_key(m.subject_id), ''), 'english'),
  coalesce(nullif(trim(coalesce(m.test_title, '')), ''), 'Online MCQ Test'),
  greatest(1, coalesce(m.time_limit_minutes, 15)),
  coalesce(m.is_active, true),
  row_number() over (
    partition by coalesce(nullif(trim(coalesce(m.test_group_id, '')), ''), nullif(trim(coalesce(m.test_title, '')), ''), m.id::text)
    order by m.created_at asc, m.id asc
  )::integer,
  trim(m.question),
  coalesce(m.option_a, ''),
  coalesce(m.option_b, ''),
  coalesce(m.option_c, ''),
  coalesce(m.option_d, ''),
  case
    when upper(trim(coalesce(m.correct_answer, ''))) in ('A', 'OPTION A', '0') then 'A'
    when upper(trim(coalesce(m.correct_answer, ''))) in ('B', 'OPTION B', '1') then 'B'
    when upper(trim(coalesce(m.correct_answer, ''))) in ('C', 'OPTION C', '2') then 'C'
    when upper(trim(coalesce(m.correct_answer, ''))) in ('D', 'OPTION D', '3') then 'D'
    when lower(trim(coalesce(m.option_b, ''))) = lower(trim(coalesce(m.correct_answer, ''))) then 'B'
    when lower(trim(coalesce(m.option_c, ''))) = lower(trim(coalesce(m.correct_answer, ''))) then 'C'
    when lower(trim(coalesce(m.option_d, ''))) = lower(trim(coalesce(m.correct_answer, ''))) then 'D'
    else 'A'
  end,
  coalesce(m.explanation, ''),
  coalesce(m.created_at, now())
from public.mcq_tests m
where nullif(trim(coalesce(m.question, '')), '') is not null
on conflict (id) do nothing;

-- Ensure starter tests exist in both mcq_tests and mcq_questions for core 6 subjects
insert into public.mcq_tests (subject_id, test_group_id, test_title, time_limit_minutes, is_active, question, option_a, option_b, option_c, option_d, correct_answer, explanation)
select v.subject_id, v.test_group_id, v.test_title, 15, true, v.question, v.option_a, v.option_b, v.option_c, v.option_d, v.correct_answer, v.explanation
from (
  values
    ('english', 'seed-eng-1', 'English Starter Practice Test', 'Antonym of "Optimistic" is:', 'Hopeful', 'Pessimistic', 'Cheerful', 'Confident', 'B', '"Optimistic" means hopeful about the future; its direct antonym is "Pessimistic" (expecting the worst).'),
    ('english', 'seed-eng-1', 'English Starter Practice Test', '"The classroom was a zoo" - Identify the figure of speech.', 'Simile', 'Metaphor', 'Alliteration', 'Oxymoron', 'B', 'It directly compares the classroom to a zoo without using "like" or "as", making it a Metaphor.'),
    ('economics', 'seed-eco-1', 'Economics Starter Practice Test', 'Which branch of economics studies individual consumers and firms?', 'Macroeconomics', 'Microeconomics', 'Public Finance', 'International Trade', 'B', 'Microeconomics focuses on individual units such as a consumer, household, or firm.'),
    ('economics', 'seed-eco-1', 'Economics Starter Practice Test', 'Who authored the book "Wealth of Nations" (1776)?', 'Alfred Marshall', 'Lionel Robbins', 'Adam Smith', 'J.M. Keynes', 'C', 'Adam Smith published "An Inquiry into the Nature and Causes of the Wealth of Nations" in 1776.'),
    ('ocm', 'seed-ocm-1', 'OCM Starter Practice Test', 'Which type of business ownership has a single owner with unlimited liability?', 'Joint Stock Company', 'Partnership', 'Sole Proprietorship', 'Co-operative Society', 'C', 'In a Sole Proprietorship, one person owns and controls the business with unlimited liability.'),
    ('ocm', 'seed-ocm-1', 'OCM Starter Practice Test', 'Trade carried on within the geographical boundaries of a country is called:', 'External Trade', 'Internal Trade', 'Entrepot Trade', 'Export Trade', 'B', 'Internal (Home) trade takes place within the domestic borders of a country.'),
    ('book-keeping', 'seed-bk-1', 'Book Keeping Starter Practice Test', 'Which side of a Ledger account records increases in Assets?', 'Credit side', 'Debit side', 'Balance sheet side', 'Trial side', 'B', 'Under modern accounting rules, increases in Asset accounts are debited.'),
    ('book-keeping', 'seed-bk-1', 'Book Keeping Starter Practice Test', 'What is the fundamental accounting equation?', 'Assets = Liabilities + Capital', 'Assets = Liabilities - Capital', 'Capital = Assets + Liabilities', 'Profit = Assets + Capital', 'A', 'Total Assets are always equal to Liabilities plus Owner''s Capital.'),
    ('sp', 'seed-sp-1', 'Secretarial Practice Starter Test', 'Who appoints the Company Secretary in a Joint Stock Company?', 'Shareholders', 'Board of Directors', 'Registrar of Companies', 'Auditors', 'B', 'The Board of Directors passes a resolution to appoint a qualified Company Secretary.'),
    ('sp', 'seed-sp-1', 'Secretarial Practice Starter Test', 'Which document defines the objectives and scope of a company?', 'Articles of Association', 'Prospectus', 'Memorandum of Association', 'Share Certificate', 'C', 'The Memorandum of Association (MoA) is the charter document defining a company''s objects and powers.'),
    ('it', 'seed-it-1', 'Information Technology Starter Test', 'Which HTML tag is used to create the largest heading?', '<head>', '<h6>', '<h1>', '<header>', 'C', '<h1> represents the highest-level, largest heading in HTML.'),
    ('it', 'seed-it-1', 'Information Technology Starter Test', 'In DBMS, what does SQL stand for?', 'Structured Query Language', 'Simple Question Logic', 'Standard Query Link', 'System Queue List', 'A', 'SQL stands for Structured Query Language, used for managing relational databases.')
) as v(subject_id, test_group_id, test_title, question, option_a, option_b, option_c, option_d, correct_answer, explanation)
where not exists (
  select 1
  from public.mcq_tests existing
  where public.normalize_subject_key(existing.subject_id) = v.subject_id
);

-- Populate explanations for existing starter questions if empty
update public.mcq_questions q
set explanation = case
  when lower(q.question_text) like '%optimistic%' then '"Optimistic" means hopeful about the future; its direct antonym is "Pessimistic".'
  when lower(q.question_text) like '%classroom was a zoo%' then 'Direct comparison without "like" or "as" is a Metaphor.'
  when lower(q.question_text) like '%individual consumers%' then 'Microeconomics studies individual consumers, households, and firms.'
  when lower(q.question_text) like '%wealth of nations%' then 'Adam Smith authored "Wealth of Nations" in 1776.'
  when lower(q.question_text) like '%single owner%' then 'A Sole Proprietorship has one owner with unlimited personal liability.'
  when lower(q.question_text) like '%geographical boundaries%' then 'Internal Trade happens within the boundaries of one country.'
  when lower(q.question_text) like '%increases in assets%' then 'Increases in Assets are recorded on the Debit side.'
  when lower(q.question_text) like '%accounting equation%' then 'The fundamental accounting equation is Assets = Liabilities + Capital.'
  when lower(q.question_text) like '%company secretary%' then 'The Board of Directors appoints the Company Secretary.'
  when lower(q.question_text) like '%objectives and scope%' then 'The Memorandum of Association defines a company''s objectives and scope.'
  when lower(q.question_text) like '%largest heading%' then '<h1> defines the largest top-level HTML heading.'
  when lower(q.question_text) like '%sql stand for%' then 'SQL stands for Structured Query Language.'
  else q.explanation
end
where coalesce(trim(q.explanation), '') = '';

-- Re-sync any newly inserted seed rows into mcq_questions
insert into public.mcq_questions (
  id,
  test_group_id,
  subject_id,
  test_title,
  time_limit_minutes,
  is_active,
  question_order,
  question_text,
  option_a,
  option_b,
  option_c,
  option_d,
  correct_answer,
  explanation,
  created_at
)
select
  m.id,
  coalesce(nullif(trim(coalesce(m.test_group_id, '')), ''), 'test-' || m.id::text),
  coalesce(nullif(public.normalize_subject_key(m.subject_id), ''), 'english'),
  coalesce(nullif(trim(coalesce(m.test_title, '')), ''), 'Online MCQ Test'),
  greatest(1, coalesce(m.time_limit_minutes, 15)),
  coalesce(m.is_active, true),
  row_number() over (
    partition by coalesce(nullif(trim(coalesce(m.test_group_id, '')), ''), m.id::text)
    order by m.created_at asc, m.id asc
  )::integer,
  trim(m.question),
  coalesce(m.option_a, ''),
  coalesce(m.option_b, ''),
  coalesce(m.option_c, ''),
  coalesce(m.option_d, ''),
  case
    when upper(trim(coalesce(m.correct_answer, ''))) in ('A', 'OPTION A', '0') then 'A'
    when upper(trim(coalesce(m.correct_answer, ''))) in ('B', 'OPTION B', '1') then 'B'
    when upper(trim(coalesce(m.correct_answer, ''))) in ('C', 'OPTION C', '2') then 'C'
    when upper(trim(coalesce(m.correct_answer, ''))) in ('D', 'OPTION D', '3') then 'D'
    else 'A'
  end,
  coalesce(m.explanation, ''),
  coalesce(m.created_at, now())
from public.mcq_tests m
where nullif(trim(coalesce(m.question, '')), '') is not null
on conflict (id) do nothing;

-- ============================================================================
-- 3. CREATE public.mcq_results TABLE & RLS (STUDENT READ/SUBMIT OWN, ADMIN ALL)
-- ============================================================================
create table if not exists public.mcq_results (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  subject_id text not null,
  test_key text not null,
  test_title text not null,
  total_questions integer not null check (total_questions > 0),
  attempted_count integer not null default 0 check (attempted_count >= 0),
  correct_count integer not null default 0 check (correct_count >= 0),
  wrong_count integer not null default 0 check (wrong_count >= 0),
  score_percent integer not null check (score_percent >= 0 and score_percent <= 100),
  passed boolean not null default false,
  time_taken_seconds integer not null default 0 check (time_taken_seconds >= 0),
  answers jsonb not null default '{}'::jsonb,
  question_results jsonb not null default '{}'::jsonb,
  submitted_at timestamptz not null default now()
);

create index if not exists mcq_results_student_idx
  on public.mcq_results (student_id, submitted_at desc);

create index if not exists mcq_results_submitted_idx
  on public.mcq_results (submitted_at desc);

alter table public.mcq_results enable row level security;
revoke all on table public.mcq_results from public, anon;
grant select, insert, update, delete on table public.mcq_results to authenticated;

drop policy if exists "Admins manage mcq_results" on public.mcq_results;
create policy "Admins manage mcq_results"
  on public.mcq_results
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Approved students view own mcq_results" on public.mcq_results;
create policy "Approved students view own mcq_results"
  on public.mcq_results
  for select
  to authenticated
  using (student_id = auth.uid() and public.is_approved_student());

drop policy if exists "Approved students submit own mcq_results" on public.mcq_results;
create policy "Approved students submit own mcq_results"
  on public.mcq_results
  for insert
  to authenticated
  with check (student_id = auth.uid() and public.is_approved_student());

-- ============================================================================
-- 4. SAFE FETCH RPCs FOR STUDENTS & ADMINS (SUPPORT ALL SUBJECTS OR 1 SUBJECT)
-- ============================================================================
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
  question_order integer,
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
    q.id,
    q.subject_id,
    q.test_group_id,
    q.test_title,
    q.time_limit_minutes,
    q.question_text as question,
    q.option_a,
    q.option_b,
    q.option_c,
    q.option_d,
    coalesce(q.is_active, true) as is_active,
    q.question_order,
    q.created_at
  from public.mcq_questions q
  where
    (v_is_admin or coalesce(q.is_active, true) = true)
    and (
      v_norm_req = ''
      or public.normalize_subject_key(q.subject_id) = v_norm_req
    )
  order by q.created_at desc, q.question_order asc, q.id asc;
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
  explanation text,
  is_active boolean,
  question_order integer,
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
    q.id,
    q.subject_id,
    q.test_group_id,
    q.test_title,
    q.time_limit_minutes,
    q.question_text as question,
    q.option_a,
    q.option_b,
    q.option_c,
    q.option_d,
    q.correct_answer,
    coalesce(q.explanation, '') as explanation,
    coalesce(q.is_active, true) as is_active,
    q.question_order,
    q.created_at
  from public.mcq_questions q
  where
    v_norm_req = ''
    or public.normalize_subject_key(q.subject_id) = v_norm_req
  order by q.created_at desc, q.question_order asc, q.id asc;
end;
$$;

revoke all on function public.get_admin_mcq_tests(text) from public, anon;
grant execute on function public.get_admin_mcq_tests(text) to authenticated, service_role;

-- ============================================================================
-- 5. SERVER-SIDE GRADING & PERSISTENCE INTO mcq_results (ALLOWS TRY AGAIN)
-- ============================================================================
drop function if exists public.submit_mcq_test(text, text, jsonb, uuid[]);
drop function if exists public.submit_mcq_test(text, text, jsonb, uuid[], integer);
create or replace function public.submit_mcq_test(
  p_subject_id text,
  p_test_id text,
  p_answers jsonb default '{}'::jsonb,
  p_question_ids uuid[] default null,
  p_time_taken_seconds integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
  v_is_approved boolean := false;
  v_answers jsonb := coalesce(p_answers, '{}'::jsonb);
  v_subject text := public.normalize_subject_key(p_subject_id);
  v_test_id text := trim(coalesce(p_test_id, ''));
  v_time_taken integer := greatest(0, coalesce(p_time_taken_seconds, 0));
  v_test_title text := null;
  v_resolved_test_name text := null;
  v_resolved_subject text := null;
  v_total integer := 0;
  v_attempted integer := 0;
  v_correct integer := 0;
  v_wrong integer := 0;
  v_percent integer := 0;
  v_passed boolean := false;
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
  v_is_approved := public.is_approved_student();

  if not v_is_admin and not v_is_approved then
    raise exception 'Only approved students or administrators can submit MCQ tests';
  end if;

  if v_test_id = '' then
    raise exception 'Test identifier is required';
  end if;

  for v_row in
    select
      q.id,
      q.subject_id,
      q.test_title,
      q.option_a,
      q.option_b,
      q.option_c,
      q.option_d,
      q.correct_answer,
      coalesce(q.explanation, '') as explanation
    from public.mcq_questions q
    where q.test_group_id = v_test_id
      and (v_is_admin or coalesce(q.is_active, true) = true)
      and (
        v_subject = ''
        or public.normalize_subject_key(q.subject_id) = v_subject
      )
    order by q.question_order asc, q.created_at asc, q.id asc
  loop
    v_total := v_total + 1;
    if v_test_title is null and nullif(trim(coalesce(v_row.test_title, '')), '') is not null then
      v_test_title := trim(v_row.test_title);
    end if;
    if v_resolved_subject is null and nullif(trim(coalesce(v_row.subject_id, '')), '') is not null then
      v_resolved_subject := public.normalize_subject_key(v_row.subject_id);
    end if;

    v_norm_correct := upper(trim(coalesce(v_row.correct_answer, '')));
    v_correct_idx := case
      when v_norm_correct in ('A', 'OPTION A', '0') then 0
      when v_norm_correct in ('B', 'OPTION B', '1') then 1
      when v_norm_correct in ('C', 'OPTION C', '2') then 2
      when v_norm_correct in ('D', 'OPTION D', '3') then 3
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

    if v_chosen_idx is not null then
      v_attempted := v_attempted + 1;
    end if;

    v_is_correct := (v_chosen_idx is not null and v_chosen_idx = v_correct_idx);
    if v_is_correct then
      v_correct := v_correct + 1;
    end if;

    v_question_results := v_question_results || jsonb_build_object(
      v_row.id::text,
      jsonb_build_object(
        'chosen_index', v_chosen_idx,
        'correct_index', v_correct_idx,
        'is_correct', v_is_correct,
        'explanation', v_row.explanation
      )
    );
  end loop;

  -- Legacy fallback to mcq_tests if test_group_id wasn't in mcq_questions yet
  if v_total = 0 then
    for v_row in
      select
        m.id,
        m.subject_id,
        m.test_title,
        m.option_a,
        m.option_b,
        m.option_c,
        m.option_d,
        m.correct_answer,
        coalesce(m.explanation, '') as explanation
      from public.mcq_tests m
      where (v_is_admin or coalesce(m.is_active, true) = true)
        and (
          v_subject = ''
          or nullif(trim(coalesce(m.subject_id, '')), '') is null
          or public.normalize_subject_key(m.subject_id) = v_subject
        )
        and (
          m.test_group_id = v_test_id
          or (nullif(trim(coalesce(m.test_group_id, '')), '') is null and m.test_title = v_test_id)
          or (p_question_ids is not null and cardinality(p_question_ids) > 0 and m.id = any(p_question_ids))
        )
      order by m.created_at asc, m.id asc
    loop
      v_total := v_total + 1;
      if v_test_title is null and nullif(trim(coalesce(v_row.test_title, '')), '') is not null then
        v_test_title := trim(v_row.test_title);
      end if;
      if v_resolved_subject is null and nullif(trim(coalesce(v_row.subject_id, '')), '') is not null then
        v_resolved_subject := public.normalize_subject_key(v_row.subject_id);
      end if;

      v_norm_correct := upper(trim(coalesce(v_row.correct_answer, '')));
      v_correct_idx := case
        when v_norm_correct in ('A', 'OPTION A', '0') then 0
        when v_norm_correct in ('B', 'OPTION B', '1') then 1
        when v_norm_correct in ('C', 'OPTION C', '2') then 2
        when v_norm_correct in ('D', 'OPTION D', '3') then 3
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

      if v_chosen_idx is not null then
        v_attempted := v_attempted + 1;
      end if;

      v_is_correct := (v_chosen_idx is not null and v_chosen_idx = v_correct_idx);
      if v_is_correct then
        v_correct := v_correct + 1;
      end if;

      v_question_results := v_question_results || jsonb_build_object(
        v_row.id::text,
        jsonb_build_object(
          'chosen_index', v_chosen_idx,
          'correct_index', v_correct_idx,
          'is_correct', v_is_correct,
          'explanation', v_row.explanation
        )
      );
    end loop;
  end if;

  if v_total = 0 then
    raise exception 'MCQ test questions not found';
  end if;

  v_wrong := greatest(0, v_attempted - v_correct);
  v_percent := round((v_correct::numeric / v_total::numeric) * 100)::integer;
  v_passed := (v_percent >= 40);
  v_resolved_test_name := coalesce(v_test_title, 'Online MCQ Test');
  v_resolved_subject := coalesce(nullif(v_resolved_subject, ''), nullif(v_subject, ''), 'english');

  -- Record submission in mcq_results (supports retakes / Try Again!)
  insert into public.mcq_results (
    student_id,
    subject_id,
    test_key,
    test_title,
    total_questions,
    attempted_count,
    correct_count,
    wrong_count,
    score_percent,
    passed,
    time_taken_seconds,
    answers,
    question_results
  )
  values (
    v_uid,
    v_resolved_subject,
    v_test_id,
    v_resolved_test_name,
    v_total,
    v_attempted,
    v_correct,
    v_wrong,
    v_percent,
    v_passed,
    v_time_taken,
    v_answers,
    v_question_results
  );

  -- Keep legacy mcq_test_attempts & test_results synced for student latest attempt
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
    )
    on conflict (student_id, subject_id, test_key) do update
      set test_title = excluded.test_title,
          marks_obtained = excluded.marks_obtained,
          total_marks = excluded.total_marks,
          percent = excluded.percent,
          question_results = excluded.question_results,
          submitted_at = now();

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
    'total', v_total,
    'attempted', v_attempted,
    'correct', v_correct,
    'wrong', v_wrong,
    'percent', v_percent,
    'passed', v_passed,
    'time_taken_seconds', v_time_taken,
    'duplicate_suppressed', false,
    'question_results', v_question_results
  );
end;
$$;

revoke all on function public.submit_mcq_test(text, text, jsonb, uuid[], integer) from public, anon;
grant execute on function public.submit_mcq_test(text, text, jsonb, uuid[], integer) to authenticated, service_role;

-- ============================================================================
-- 6. ADMIN RESULTS & TEST MANAGEMENT RPCs
-- ============================================================================
drop function if exists public.get_admin_mcq_results();
create or replace function public.get_admin_mcq_results()
returns table (
  id uuid,
  student_id uuid,
  student_name text,
  student_email text,
  division text,
  roll_no text,
  subject_id text,
  test_key text,
  test_title text,
  total_questions integer,
  attempted_count integer,
  correct_count integer,
  wrong_count integer,
  score_percent integer,
  passed boolean,
  time_taken_seconds integer,
  submitted_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only administrators can view all student MCQ results';
  end if;

  return query
  select
    r.id,
    r.student_id,
    coalesce(
      nullif(trim(coalesce(p.first_name, '') || ' ' || coalesce(p.surname, '')), ''),
      nullif(trim(coalesce(p.full_name, '')), ''),
      nullif(trim(coalesce(p.email, '')), ''),
      'Student'
    ) as student_name,
    coalesce(p.email, '') as student_email,
    coalesce(nullif(trim(coalesce(p.division, '')), ''), nullif(trim(coalesce(p.class_name, '')), ''), '-') as division,
    coalesce(nullif(trim(coalesce(p.roll_no, '')), ''), '-') as roll_no,
    r.subject_id,
    r.test_key,
    r.test_title,
    r.total_questions,
    r.attempted_count,
    r.correct_count,
    r.wrong_count,
    r.score_percent,
    r.passed,
    r.time_taken_seconds,
    r.submitted_at
  from public.mcq_results r
  left join public.profiles p on p.id = r.student_id
  order by r.submitted_at desc;
end;
$$;

revoke all on function public.get_admin_mcq_results() from public, anon;
grant execute on function public.get_admin_mcq_results() to authenticated, service_role;

drop function if exists public.admin_save_mcq_test(text, text, text, integer, boolean, jsonb);
create or replace function public.admin_save_mcq_test(
  p_test_group_id text,
  p_subject_id text,
  p_test_title text,
  p_time_limit_minutes integer,
  p_is_active boolean,
  p_questions jsonb
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_group_id text := coalesce(nullif(trim(coalesce(p_test_group_id, '')), ''), 'test-' || extract(epoch from now())::bigint::text);
  v_subject text := coalesce(nullif(public.normalize_subject_key(p_subject_id), ''), 'english');
  v_title text := trim(coalesce(p_test_title, ''));
  v_limit integer := greatest(1, coalesce(p_time_limit_minutes, 15));
  v_active boolean := coalesce(p_is_active, true);
  v_idx integer := 0;
  v_q jsonb;
  v_q_id uuid;
  v_correct text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only administrators can save MCQ tests';
  end if;

  if v_title = '' then
    raise exception 'Test Name is required';
  end if;

  if p_questions is null or jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) = 0 then
    raise exception 'At least one question is required';
  end if;

  -- Replace questions for this test_group_id cleanly in both mcq_questions and mcq_tests
  delete from public.mcq_questions where test_group_id = v_group_id;
  delete from public.mcq_tests where test_group_id = v_group_id;

  for v_q in select * from jsonb_array_elements(p_questions)
  loop
    v_idx := v_idx + 1;
    v_q_id := gen_random_uuid();
    v_correct := upper(trim(coalesce(v_q ->> 'correct_answer', 'A')));
    if v_correct not in ('A', 'B', 'C', 'D') then
      v_correct := 'A';
    end if;

    insert into public.mcq_questions (
      id,
      test_group_id,
      subject_id,
      test_title,
      time_limit_minutes,
      is_active,
      question_order,
      question_text,
      option_a,
      option_b,
      option_c,
      option_d,
      correct_answer,
      explanation
    )
    values (
      v_q_id,
      v_group_id,
      v_subject,
      v_title,
      v_limit,
      v_active,
      v_idx,
      trim(coalesce(v_q ->> 'question', '')),
      trim(coalesce(v_q ->> 'option_a', '')),
      trim(coalesce(v_q ->> 'option_b', '')),
      trim(coalesce(v_q ->> 'option_c', '')),
      trim(coalesce(v_q ->> 'option_d', '')),
      v_correct,
      trim(coalesce(v_q ->> 'explanation', ''))
    );

    insert into public.mcq_tests (
      id,
      subject_id,
      test_group_id,
      test_title,
      time_limit_minutes,
      is_active,
      question,
      option_a,
      option_b,
      option_c,
      option_d,
      correct_answer,
      explanation
    )
    values (
      v_q_id,
      v_subject,
      v_group_id,
      v_title,
      v_limit,
      v_active,
      trim(coalesce(v_q ->> 'question', '')),
      trim(coalesce(v_q ->> 'option_a', '')),
      trim(coalesce(v_q ->> 'option_b', '')),
      trim(coalesce(v_q ->> 'option_c', '')),
      trim(coalesce(v_q ->> 'option_d', '')),
      v_correct,
      trim(coalesce(v_q ->> 'explanation', ''))
    );
  end loop;

  return v_group_id;
end;
$$;

revoke all on function public.admin_save_mcq_test(text, text, text, integer, boolean, jsonb) from public, anon;
grant execute on function public.admin_save_mcq_test(text, text, text, integer, boolean, jsonb) to authenticated, service_role;

drop function if exists public.admin_delete_mcq_test(text, uuid[]);
create or replace function public.admin_delete_mcq_test(
  p_test_group_id text,
  p_question_ids uuid[] default null
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only administrators can delete MCQ tests';
  end if;

  if nullif(trim(coalesce(p_test_group_id, '')), '') is not null then
    delete from public.mcq_questions where test_group_id = trim(p_test_group_id);
    delete from public.mcq_tests where test_group_id = trim(p_test_group_id);
  end if;

  if p_question_ids is not null and cardinality(p_question_ids) > 0 then
    delete from public.mcq_questions where id = any(p_question_ids);
    delete from public.mcq_tests where id = any(p_question_ids);
  end if;

  return true;
end;
$$;

revoke all on function public.admin_delete_mcq_test(text, uuid[]) from public, anon;
grant execute on function public.admin_delete_mcq_test(text, uuid[]) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
