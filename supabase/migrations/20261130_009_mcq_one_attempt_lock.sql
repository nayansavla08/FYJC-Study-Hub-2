-- Phase 9 Migration: Strict One-Time Attempt Lock for Online MCQ Tests
-- Enforces at the database level that each student can attempt each MCQ test
-- ONLY ONCE forever (blocks retakes, score overwrites, and bypass attempts).
-- Safe & Idempotent. Reversible via 20261130_009_mcq_one_attempt_lock.rollback.sql

begin;

-- ============================================================================
-- 1. ADD attempted & attempted_at COLUMNS TO public.mcq_results
-- ============================================================================
alter table public.mcq_results
  add column if not exists attempted boolean not null default true,
  add column if not exists attempted_at timestamptz not null default now();

update public.mcq_results
set attempted = true,
    attempted_at = coalesce(attempted_at, submitted_at, now())
where attempted is distinct from true
   or attempted_at is null;

-- Backfill any legacy Phase 6 attempts into mcq_results so historical students stay locked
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
  attempted,
  attempted_at,
  submitted_at
)
select
  a.student_id,
  coalesce(nullif(public.normalize_subject_key(a.subject_id), ''), 'english'),
  trim(a.test_key),
  coalesce(nullif(trim(a.test_title), ''), 'Online MCQ Test'),
  greatest(1, a.total_marks),
  greatest(0, a.total_marks),
  greatest(0, a.marks_obtained),
  greatest(0, a.total_marks - a.marks_obtained),
  greatest(0, least(100, a.percent)),
  (a.percent >= 40),
  0,
  '{}'::jsonb,
  coalesce(a.question_results, '{}'::jsonb),
  true,
  coalesce(a.submitted_at, now()),
  coalesce(a.submitted_at, now())
from public.mcq_test_attempts a
where nullif(trim(coalesce(a.test_key, '')), '') is not null
  and not exists (
    select 1
    from public.mcq_results r
    where r.student_id = a.student_id
      and r.test_key = trim(a.test_key)
  );

-- Keep only the first (earliest) attempt per (student_id, test_key) if duplicates existed
delete from public.mcq_results r
where r.id not in (
  select distinct on (student_id, test_key) id
  from public.mcq_results
  order by student_id, test_key, coalesce(attempted_at, submitted_at) asc, id asc
);

-- Enforce strict database-level uniqueness: 1 row per (student_id, test_key)
alter table public.mcq_results
  drop constraint if exists mcq_results_one_attempt_per_student;
alter table public.mcq_results
  add constraint mcq_results_one_attempt_per_student unique (student_id, test_key);

-- Harden RLS: students can ONLY read their own locked result; all submissions
-- must go through submit_mcq_test() security-definer grading RPC.
alter table public.mcq_results enable row level security;
revoke all on table public.mcq_results from public, anon;
grant select, insert, update, delete on table public.mcq_results to authenticated;

drop policy if exists "Approved students submit own mcq_results" on public.mcq_results;
drop policy if exists "Approved students view own mcq_results" on public.mcq_results;
create policy "Approved students view own mcq_results"
  on public.mcq_results
  for select
  to authenticated
  using (student_id = auth.uid() and public.is_approved_student());

drop policy if exists "Admins manage mcq_results" on public.mcq_results;
create policy "Admins manage mcq_results"
  on public.mcq_results
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- 2. RPC: FETCH CURRENT STUDENT'S COMPLETED/LOCKED ATTEMPTS
-- ============================================================================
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

  -- Admins previewing tests are never locked out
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
    coalesce(r.attempted, true) as attempted,
    coalesce(r.attempted_at, r.submitted_at) as attempted_at
  from public.mcq_results r
  where r.student_id = v_uid
  order by coalesce(r.attempted_at, r.submitted_at) desc;
end;
$$;

revoke all on function public.get_my_mcq_attempts() from public, anon;
grant execute on function public.get_my_mcq_attempts() to authenticated, service_role;

-- ============================================================================
-- 3. RPC: PRE-START DATABASE CHECK FOR student_id + test_id
-- ============================================================================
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
      'question_results', coalesce(v_existing.question_results, '{}'::jsonb)
    );
  end if;

  return jsonb_build_object('attempted', false);
end;
$$;

revoke all on function public.check_student_mcq_attempt(text) from public, anon;
grant execute on function public.check_student_mcq_attempt(text) to authenticated, service_role;

-- ============================================================================
-- 4. UPDATE submit_mcq_test: HARD DATABASE-LEVEL ONE-ATTEMPT LOCK
-- ============================================================================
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
  v_now timestamptz := now();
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

  -- Persist permanently ONLY for students; Admin previews do not lock or clutter Student Results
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
      true,
      v_now,
      v_now
    );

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
    'question_results', v_question_results
  );
end;
$$;

revoke all on function public.submit_mcq_test(text, text, jsonb, uuid[], integer) from public, anon;
grant execute on function public.submit_mcq_test(text, text, jsonb, uuid[], integer) to authenticated, service_role;

-- Update get_admin_mcq_results to exclude admin previews and sort by attempted_at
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
    coalesce(r.attempted_at, r.submitted_at) as submitted_at
  from public.mcq_results r
  left join public.profiles p on p.id = r.student_id
  where coalesce(lower(trim(p.role)), 'student') <> 'admin'
    and lower(coalesce(p.email, '')) <> 'nayansavla08@gmail.com'
  order by coalesce(r.attempted_at, r.submitted_at) desc;
end;
$$;

revoke all on function public.get_admin_mcq_results() from public, anon;
grant execute on function public.get_admin_mcq_results() to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
