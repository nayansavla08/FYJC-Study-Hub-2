-- Phase 4 Migration: Examination & Student Data Protection
-- Reversible via 20261129_004_phase4_exam_student_data.rollback.sql
--
-- Protects:
--   1. public.mcq_tests: removes student direct table SELECT (which exposed correct_answer),
--      introduces safe get_student_mcq_tests() RPC (without correct_answer), and
--      introduces server-side submit_mcq_test() grading & verified test_results persistence
--      with advisory-lock duplicate-submission protection.
--   2. public.test_results & public.passpulse_marks: enforces marks bounds CHECK constraints
--      and strict student role + profile_completed + approval_status isolation.
--   3. public.student_queries, public.insider_news, public.holidays, public.rules_regulations:
--      revokes leftover anon SELECT / excess privileges and standardizes RLS onto
--      public.is_admin() and public.is_approved_student() / verified student ownership.

begin;

-- ============================================================================
-- 1. HIDE mcq_tests.correct_answer FROM DIRECT STUDENT TABLE READS
-- ============================================================================
revoke all on table public.mcq_tests from public, anon;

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

-- ============================================================================
-- 2. SAFE STUDENT MCQ FETCH RPC (NEVER EXPOSES correct_answer)
-- ============================================================================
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
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null
     or (not public.is_admin() and not public.is_approved_student()) then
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
    m.created_at
  from public.mcq_tests m
  where
    p_subject_id is null
    or trim(p_subject_id) = ''
    or nullif(trim(coalesce(m.subject_id, '')), '') is null
    or trim(m.subject_id) = trim(p_subject_id)
  order by m.created_at desc, m.id asc;
end;
$$;

revoke all on function public.get_student_mcq_tests(text) from public, anon;
grant execute on function public.get_student_mcq_tests(text) to authenticated, service_role;

-- ============================================================================
-- 3. SERVER-SIDE MCQ GRADING & VERIFIED RESULT PERSISTENCE RPC
-- ============================================================================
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
  v_duplicate_suppressed boolean := false;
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

  -- Record verified score server-side for student submissions with race/double-click dedup
  if not v_is_admin then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtext(v_uid::text || ':' || v_test_id)
    );

    if exists (
      select 1
      from public.test_results tr
      where tr.student_id = v_uid
        and tr.test_name = v_resolved_test_name
        and tr.subject = v_resolved_subject
        and tr.marks_obtained = v_correct
        and tr.total_marks = v_total
        and tr.test_date = current_date
        and tr.created_at >= now() - interval '5 seconds'
    ) then
      v_duplicate_suppressed := true;
    else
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
  end if;

  return jsonb_build_object(
    'correct', v_correct,
    'total', v_total,
    'percent', v_percent,
    'duplicate_suppressed', v_duplicate_suppressed,
    'question_results', v_question_results
  );
end;
$$;

revoke all on function public.submit_mcq_test(text, text, jsonb, uuid[]) from public, anon;
grant execute on function public.submit_mcq_test(text, text, jsonb, uuid[]) to authenticated, service_role;

-- ============================================================================
-- 4. HARDEN test_results INTEGRITY
-- ============================================================================
revoke all on table public.test_results from public, anon;

alter table public.test_results
  drop constraint if exists test_results_marks_non_negative,
  drop constraint if exists test_results_total_positive,
  drop constraint if exists test_results_marks_within_total;

alter table public.test_results
  add constraint test_results_marks_non_negative check (marks_obtained >= 0),
  add constraint test_results_total_positive check (total_marks > 0),
  add constraint test_results_marks_within_total check (marks_obtained <= total_marks);

-- ============================================================================
-- 5. HARDEN passpulse_marks, student_queries, insider_news, holidays, rules
-- ============================================================================
revoke all on table public.passpulse_marks from public, anon;
drop policy if exists "Approved students view own PassPulse" on public.passpulse_marks;
create policy "Approved students view own PassPulse"
  on public.passpulse_marks
  for select
  to authenticated
  using (
    student_id = auth.uid()
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and lower(trim(coalesce(p.role, ''))) = 'student'
        and p.profile_completed = true
        and lower(trim(coalesce(p.approval_status, ''))) = 'approved'
    )
  );

alter table public.passpulse_marks
  drop constraint if exists passpulse_marks_obtained_non_negative,
  drop constraint if exists passpulse_marks_total_positive,
  drop constraint if exists passpulse_marks_passing_non_negative,
  drop constraint if exists passpulse_marks_passing_within_total,
  drop constraint if exists passpulse_marks_obtained_within_total;

alter table public.passpulse_marks
  add constraint passpulse_marks_obtained_non_negative check (marks_obtained is null or marks_obtained >= 0),
  add constraint passpulse_marks_total_positive check (total_marks > 0),
  add constraint passpulse_marks_passing_non_negative check (passing_marks >= 0),
  add constraint passpulse_marks_passing_within_total check (passing_marks <= total_marks),
  add constraint passpulse_marks_obtained_within_total check (marks_obtained is null or marks_obtained <= total_marks);

revoke all on table public.student_queries from public, anon;
drop policy if exists "Students view own queries" on public.student_queries;
create policy "Students view own queries"
  on public.student_queries
  for select
  to authenticated
  using (
    public.is_admin()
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
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and lower(trim(coalesce(p.role, ''))) = 'student'
        and p.profile_completed = true
        and lower(trim(coalesce(p.approval_status, ''))) = 'approved'
    )
  );

revoke all on table public.insider_news from public, anon;
drop policy if exists "Completed approved students view insider news" on public.insider_news;
create policy "Completed approved students view insider news"
  on public.insider_news
  for select
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and lower(trim(coalesce(p.role, ''))) = 'student'
        and p.profile_completed = true
        and lower(trim(coalesce(p.approval_status, ''))) = 'approved'
    )
  );

revoke all on table public.holidays from public, anon;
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

revoke all on table public.rules_regulations from public, anon;
revoke references, trigger, truncate on table public.rules_regulations from authenticated;
drop policy if exists "Admins can delete rules" on public.rules_regulations;
drop policy if exists "Admins can insert rules" on public.rules_regulations;
drop policy if exists "Admins can update rules" on public.rules_regulations;
drop policy if exists "Approved students and admins can read rules" on public.rules_regulations;
drop policy if exists "Admins manage rules" on public.rules_regulations;

create policy "Admins manage rules"
  on public.rules_regulations
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Approved students and admins can read rules"
  on public.rules_regulations
  for select
  to authenticated
  using (public.is_admin() or public.is_approved_student());

commit;

notify pgrst, 'reload schema';
