-- Phase 28 Migration: Question Difficulty Bifurcation (Easy/Medium/Hard) & Auto-Save MCQ Progress
-- Adds difficulty level support for MCQ questions, stores Easy/Medium/Hard score breakdown on mcq_results,
-- and provides persistent auto-save/resume progress in mcq_progress for in-progress student attempts.
-- Safe & Idempotent.

begin;

-- ============================================================================
-- 1. ADD difficulty COLUMN TO mcq_tests & mcq_questions
-- ============================================================================
alter table public.mcq_tests
  add column if not exists difficulty text not null default 'Medium';

alter table public.mcq_questions
  add column if not exists difficulty text not null default 'Medium';

alter table public.mcq_tests
  drop constraint if exists mcq_tests_difficulty_check;
alter table public.mcq_tests
  add constraint mcq_tests_difficulty_check check (difficulty in ('Easy', 'Medium', 'Hard'));

alter table public.mcq_questions
  drop constraint if exists mcq_questions_difficulty_check;
alter table public.mcq_questions
  add constraint mcq_questions_difficulty_check check (difficulty in ('Easy', 'Medium', 'Hard'));

-- Tag Economics, OCM, and SP Chapter MCQ questions by question_order (or seed UUID suffix)
update public.mcq_questions q
set difficulty = case
  when q.question_order in (1, 2, 6) then 'Easy'
  when q.question_order in (3, 4, 5, 7) then 'Medium'
  when q.question_order in (8, 9, 10) then 'Hard'
  else coalesce(nullif(trim(q.difficulty), ''), 'Medium')
end
where q.test_group_id ~ '^(ocm|economics|sp)-ch[0-9]+-mcq$'
   or q.id::text ~ '^[567]0000000-00[01][0-9]-4000-8000-0000000000(0[1-9]|10)$';

update public.mcq_tests m
set difficulty = coalesce(
  (select q.difficulty from public.mcq_questions q where q.id = m.id limit 1),
  case
    when right(m.id::text, 4) in ('0001', '0002', '0006') then 'Easy'
    when right(m.id::text, 4) in ('0003', '0004', '0005', '0007') then 'Medium'
    when right(m.id::text, 4) in ('0008', '0009', '0010') then 'Hard'
    else 'Medium'
  end
)
where m.test_group_id ~ '^(ocm|economics|sp)-ch[0-9]+-mcq$'
   or m.id::text ~ '^[567]0000000-00[01][0-9]-4000-8000-0000000000(0[1-9]|10)$';

-- ============================================================================
-- 2. ADD DIFFICULTY BIFURCATION COLUMNS TO mcq_results
-- ============================================================================
alter table public.mcq_results
  add column if not exists easy_total integer not null default 0,
  add column if not exists easy_correct integer not null default 0,
  add column if not exists medium_total integer not null default 0,
  add column if not exists medium_correct integer not null default 0,
  add column if not exists hard_total integer not null default 0,
  add column if not exists hard_correct integer not null default 0,
  add column if not exists difficulty_breakdown jsonb not null default '{}'::jsonb;

-- ============================================================================
-- 3. CREATE public.mcq_progress TABLE FOR AUTO-SAVE & EXIT-RESUME
-- ============================================================================
create table if not exists public.mcq_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  subject_id text not null,
  test_key text not null,
  answers jsonb not null default '{}'::jsonb,
  current_question_index integer not null default 0 check (current_question_index >= 0),
  remaining_seconds integer not null default 0 check (remaining_seconds >= 0),
  updated_at timestamptz not null default now(),
  constraint mcq_progress_student_test_unique unique (student_id, test_key)
);

create index if not exists mcq_progress_student_test_idx
  on public.mcq_progress (student_id, test_key);

alter table public.mcq_progress enable row level security;
revoke all on table public.mcq_progress from public, anon;
grant select, insert, update, delete on table public.mcq_progress to authenticated;

drop policy if exists "Approved students manage own mcq_progress" on public.mcq_progress;
create policy "Approved students manage own mcq_progress"
  on public.mcq_progress
  for all
  to authenticated
  using (student_id = auth.uid() and public.is_approved_student())
  with check (student_id = auth.uid() and public.is_approved_student());

drop policy if exists "Admins view mcq_progress" on public.mcq_progress;
create policy "Admins view mcq_progress"
  on public.mcq_progress
  for select
  to authenticated
  using (public.is_admin());

-- ============================================================================
-- 4. RPCs FOR AUTO-SAVE PROGRESS (save / get / clear)
-- ============================================================================
drop function if exists public.save_mcq_progress(text, text, jsonb, integer, integer);
create or replace function public.save_mcq_progress(
  p_subject_id text,
  p_test_id text,
  p_answers jsonb default '{}'::jsonb,
  p_current_question_index integer default 0,
  p_remaining_seconds integer default 0
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_test_id text := trim(coalesce(p_test_id, ''));
  v_subject text := coalesce(nullif(public.normalize_subject_key(p_subject_id), ''), 'economics');
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if public.is_admin() then
    return true;
  end if;

  if not public.is_approved_student() then
    raise exception 'Only approved students can save MCQ progress';
  end if;

  if v_test_id = '' then
    return false;
  end if;

  -- Do not save progress if already submitted
  if exists (
    select 1 from public.mcq_results r
    where r.student_id = v_uid and r.test_key = v_test_id
  ) then
    return false;
  end if;

  insert into public.mcq_progress (
    student_id,
    subject_id,
    test_key,
    answers,
    current_question_index,
    remaining_seconds,
    updated_at
  )
  values (
    v_uid,
    v_subject,
    v_test_id,
    coalesce(p_answers, '{}'::jsonb),
    greatest(0, coalesce(p_current_question_index, 0)),
    greatest(0, coalesce(p_remaining_seconds, 0)),
    now()
  )
  on conflict (student_id, test_key) do update
    set subject_id = excluded.subject_id,
        answers = excluded.answers,
        current_question_index = excluded.current_question_index,
        remaining_seconds = excluded.remaining_seconds,
        updated_at = now();

  return true;
end;
$$;

revoke all on function public.save_mcq_progress(text, text, jsonb, integer, integer) from public, anon;
grant execute on function public.save_mcq_progress(text, text, jsonb, integer, integer) to authenticated, service_role;

drop function if exists public.get_mcq_progress(text);
create or replace function public.get_mcq_progress(
  p_test_id text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_test_id text := trim(coalesce(p_test_id, ''));
  v_rec record;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if public.is_admin() or v_test_id = '' then
    return jsonb_build_object('found', false);
  end if;

  if not public.is_approved_student() then
    return jsonb_build_object('found', false);
  end if;

  select
    p.answers,
    p.current_question_index,
    p.remaining_seconds,
    p.updated_at
  into v_rec
  from public.mcq_progress p
  where p.student_id = v_uid
    and p.test_key = v_test_id
  limit 1;

  if not found then
    return jsonb_build_object('found', false);
  end if;

  return jsonb_build_object(
    'found', true,
    'answers', coalesce(v_rec.answers, '{}'::jsonb),
    'current_question_index', v_rec.current_question_index,
    'remaining_seconds', v_rec.remaining_seconds,
    'updated_at', v_rec.updated_at
  );
end;
$$;

revoke all on function public.get_mcq_progress(text) from public, anon;
grant execute on function public.get_mcq_progress(text) to authenticated, service_role;

drop function if exists public.clear_mcq_progress(text);
create or replace function public.clear_mcq_progress(
  p_test_id text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_test_id text := trim(coalesce(p_test_id, ''));
begin
  if v_uid is null or v_test_id = '' then
    return false;
  end if;

  delete from public.mcq_progress
  where student_id = v_uid
    and test_key = v_test_id;

  return true;
end;
$$;

revoke all on function public.clear_mcq_progress(text) from public, anon;
grant execute on function public.clear_mcq_progress(text) to authenticated, service_role;

-- ============================================================================
-- 5. UPDATE FETCH, SAVE, ATTEMPTS & SUBMIT RPCs WITH DIFFICULTY SUPPORT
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
  difficulty text,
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
    coalesce(nullif(trim(q.difficulty), ''), 'Medium') as difficulty,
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
  difficulty text,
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
    coalesce(nullif(trim(q.difficulty), ''), 'Medium') as difficulty,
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
  v_diff text;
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

    v_diff := initcap(lower(trim(coalesce(v_q ->> 'difficulty', 'Medium'))));
    if v_diff not in ('Easy', 'Medium', 'Hard') then
      v_diff := 'Medium';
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
      difficulty,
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
      v_diff,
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
      difficulty,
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
      v_diff,
      trim(coalesce(v_q ->> 'explanation', ''))
    );
  end loop;

  return v_group_id;
end;
$$;

revoke all on function public.admin_save_mcq_test(text, text, text, integer, boolean, jsonb) from public, anon;
grant execute on function public.admin_save_mcq_test(text, text, text, integer, boolean, jsonb) to authenticated, service_role;

drop function if exists public.get_my_mcq_attempts();
create or replace function public.get_my_mcq_attempts()
returns table (
  test_key text,
  subject_id text,
  test_title text,
  total_questions integer,
  attempted_count integer,
  correct_count integer,
  wrong_count integer,
  score_percent integer,
  passed boolean,
  time_taken_seconds integer,
  question_results jsonb,
  difficulty_breakdown jsonb,
  attempted boolean,
  attempted_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if public.is_admin() then
    return;
  end if;

  if not public.is_approved_student() then
    raise exception 'Only approved students can view MCQ attempt status';
  end if;

  return query
  select
    r.test_key,
    r.subject_id,
    r.test_title,
    r.total_questions,
    r.attempted_count,
    r.correct_count,
    r.wrong_count,
    r.score_percent,
    r.passed,
    r.time_taken_seconds,
    r.question_results,
    coalesce(
      nullif(r.difficulty_breakdown, '{}'::jsonb),
      jsonb_build_object(
        'easy', jsonb_build_object('total', coalesce(r.easy_total, 0), 'correct', coalesce(r.easy_correct, 0)),
        'medium', jsonb_build_object('total', coalesce(r.medium_total, 0), 'correct', coalesce(r.medium_correct, 0)),
        'hard', jsonb_build_object('total', coalesce(r.hard_total, 0), 'correct', coalesce(r.hard_correct, 0))
      )
    ) as difficulty_breakdown,
    coalesce(r.attempted, true) as attempted,
    coalesce(r.attempted_at, r.submitted_at) as attempted_at
  from public.mcq_results r
  where r.student_id = v_uid
  order by coalesce(r.attempted_at, r.submitted_at) desc;
end;
$$;

revoke all on function public.get_my_mcq_attempts() from public, anon;
grant execute on function public.get_my_mcq_attempts() to authenticated, service_role;

drop function if exists public.check_student_mcq_attempt(text);
create or replace function public.check_student_mcq_attempt(
  p_test_id text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_test_id text := trim(coalesce(p_test_id, ''));
  v_existing record;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if public.is_admin() then
    return jsonb_build_object('attempted', false);
  end if;

  if not public.is_approved_student() then
    raise exception 'Only approved students can access MCQ tests';
  end if;

  if v_test_id = '' then
    return jsonb_build_object('attempted', false);
  end if;

  select
    r.test_key,
    r.subject_id,
    r.test_title,
    r.total_questions,
    r.attempted_count,
    r.correct_count,
    r.wrong_count,
    r.score_percent,
    r.passed,
    r.time_taken_seconds,
    r.question_results,
    coalesce(
      nullif(r.difficulty_breakdown, '{}'::jsonb),
      jsonb_build_object(
        'easy', jsonb_build_object('total', coalesce(r.easy_total, 0), 'correct', coalesce(r.easy_correct, 0)),
        'medium', jsonb_build_object('total', coalesce(r.medium_total, 0), 'correct', coalesce(r.medium_correct, 0)),
        'hard', jsonb_build_object('total', coalesce(r.hard_total, 0), 'correct', coalesce(r.hard_correct, 0))
      )
    ) as difficulty_breakdown,
    coalesce(r.attempted_at, r.submitted_at) as attempted_at
  into v_existing
  from public.mcq_results r
  where r.student_id = v_uid
    and r.test_key = v_test_id
  limit 1;

  if found then
    return jsonb_build_object(
      'attempted', true,
      'test_key', v_existing.test_key,
      'subject_id', v_existing.subject_id,
      'test_title', v_existing.test_title,
      'total', v_existing.total_questions,
      'attempted_count', v_existing.attempted_count,
      'correct', v_existing.correct_count,
      'wrong', v_existing.wrong_count,
      'percent', v_existing.score_percent,
      'passed', v_existing.passed,
      'time_taken_seconds', v_existing.time_taken_seconds,
      'attempted_at', v_existing.attempted_at,
      'difficulty_breakdown', coalesce(v_existing.difficulty_breakdown, '{}'::jsonb),
      'question_results', coalesce(v_existing.question_results, '{}'::jsonb)
    );
  end if;

  return jsonb_build_object('attempted', false);
end;
$$;

revoke all on function public.check_student_mcq_attempt(text) from public, anon;
grant execute on function public.check_student_mcq_attempt(text) to authenticated, service_role;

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
  v_existing record;
  v_test_title text := null;
  v_resolved_test_name text := null;
  v_resolved_subject text := null;
  v_total integer := 0;
  v_attempted integer := 0;
  v_correct integer := 0;
  v_wrong integer := 0;
  v_percent integer := 0;
  v_passed boolean := false;
  v_easy_total integer := 0;
  v_easy_correct integer := 0;
  v_medium_total integer := 0;
  v_medium_correct integer := 0;
  v_hard_total integer := 0;
  v_hard_correct integer := 0;
  v_diff_breakdown jsonb := '{}'::jsonb;
  v_now timestamptz := now();
  v_question_results jsonb := '{}'::jsonb;
  v_row record;
  v_correct_idx integer;
  v_chosen_raw text;
  v_chosen_idx integer;
  v_is_correct boolean;
  v_norm_correct text;
  v_diff text;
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

  -- STRICT ONE-ATTEMPT LOCK FOR STUDENTS
  if not v_is_admin then
    perform pg_advisory_xact_lock(hashtext(v_uid::text || ':mcq:' || v_test_id));

    select
      r.total_questions,
      r.attempted_count,
      r.correct_count,
      r.wrong_count,
      r.score_percent,
      r.passed,
      r.time_taken_seconds,
      coalesce(r.attempted_at, r.submitted_at) as attempted_at,
      coalesce(
        nullif(r.difficulty_breakdown, '{}'::jsonb),
        jsonb_build_object(
          'easy', jsonb_build_object('total', coalesce(r.easy_total, 0), 'correct', coalesce(r.easy_correct, 0)),
          'medium', jsonb_build_object('total', coalesce(r.medium_total, 0), 'correct', coalesce(r.medium_correct, 0)),
          'hard', jsonb_build_object('total', coalesce(r.hard_total, 0), 'correct', coalesce(r.hard_correct, 0))
        )
      ) as difficulty_breakdown,
      r.question_results
    into v_existing
    from public.mcq_results r
    where r.student_id = v_uid
      and r.test_key = v_test_id
    limit 1;

    if found then
      return jsonb_build_object(
        'total', v_existing.total_questions,
        'attempted', v_existing.attempted_count,
        'correct', v_existing.correct_count,
        'wrong', v_existing.wrong_count,
        'percent', v_existing.score_percent,
        'passed', v_existing.passed,
        'time_taken_seconds', v_existing.time_taken_seconds,
        'attempted_at', v_existing.attempted_at,
        'duplicate_suppressed', true,
        'already_attempted', true,
        'difficulty_breakdown', coalesce(v_existing.difficulty_breakdown, '{}'::jsonb),
        'question_results', coalesce(v_existing.question_results, '{}'::jsonb)
      );
    end if;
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
      coalesce(nullif(trim(q.difficulty), ''), 'Medium') as difficulty,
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

    v_diff := initcap(lower(trim(coalesce(v_row.difficulty, 'Medium'))));
    if v_diff not in ('Easy', 'Medium', 'Hard') then
      v_diff := 'Medium';
    end if;

    if v_diff = 'Easy' then
      v_easy_total := v_easy_total + 1;
      if v_is_correct then v_easy_correct := v_easy_correct + 1; end if;
    elsif v_diff = 'Hard' then
      v_hard_total := v_hard_total + 1;
      if v_is_correct then v_hard_correct := v_hard_correct + 1; end if;
    else
      v_medium_total := v_medium_total + 1;
      if v_is_correct then v_medium_correct := v_medium_correct + 1; end if;
    end if;

    v_question_results := v_question_results || jsonb_build_object(
      v_row.id::text,
      jsonb_build_object(
        'chosen_index', v_chosen_idx,
        'correct_index', v_correct_idx,
        'is_correct', v_is_correct,
        'difficulty', v_diff,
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
        coalesce(nullif(trim(m.difficulty), ''), 'Medium') as difficulty,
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

      v_diff := initcap(lower(trim(coalesce(v_row.difficulty, 'Medium'))));
      if v_diff not in ('Easy', 'Medium', 'Hard') then
        v_diff := 'Medium';
      end if;

      if v_diff = 'Easy' then
        v_easy_total := v_easy_total + 1;
        if v_is_correct then v_easy_correct := v_easy_correct + 1; end if;
      elsif v_diff = 'Hard' then
        v_hard_total := v_hard_total + 1;
        if v_is_correct then v_hard_correct := v_hard_correct + 1; end if;
      else
        v_medium_total := v_medium_total + 1;
        if v_is_correct then v_medium_correct := v_medium_correct + 1; end if;
      end if;

      v_question_results := v_question_results || jsonb_build_object(
        v_row.id::text,
        jsonb_build_object(
          'chosen_index', v_chosen_idx,
          'correct_index', v_correct_idx,
          'is_correct', v_is_correct,
          'difficulty', v_diff,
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
  v_diff_breakdown := jsonb_build_object(
    'easy', jsonb_build_object('total', v_easy_total, 'correct', v_easy_correct),
    'medium', jsonb_build_object('total', v_medium_total, 'correct', v_medium_correct),
    'hard', jsonb_build_object('total', v_hard_total, 'correct', v_hard_correct)
  );

  if not v_is_admin then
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
      question_results,
      easy_total,
      easy_correct,
      medium_total,
      medium_correct,
      hard_total,
      hard_correct,
      difficulty_breakdown,
      attempted,
      attempted_at,
      submitted_at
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
      v_question_results,
      v_easy_total,
      v_easy_correct,
      v_medium_total,
      v_medium_correct,
      v_hard_total,
      v_hard_correct,
      v_diff_breakdown,
      true,
      v_now,
      v_now
    );

    -- Remove any auto-saved draft progress now that test is finally submitted
    delete from public.mcq_progress
    where student_id = v_uid
      and test_key = v_test_id;

    insert into public.mcq_test_attempts (
      student_id,
      subject_id,
      test_key,
      test_title,
      marks_obtained,
      total_marks,
      percent,
      question_results,
      submitted_at
    )
    values (
      v_uid,
      v_resolved_subject,
      v_test_id,
      v_resolved_test_name,
      v_correct,
      v_total,
      v_percent,
      v_question_results,
      v_now
    )
    on conflict (student_id, subject_id, test_key) do nothing;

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
    'attempted_at', v_now,
    'duplicate_suppressed', false,
    'already_attempted', false,
    'difficulty_breakdown', v_diff_breakdown,
    'question_results', v_question_results
  );
end;
$$;

revoke all on function public.submit_mcq_test(text, text, jsonb, uuid[], integer) from public, anon;
grant execute on function public.submit_mcq_test(text, text, jsonb, uuid[], integer) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
