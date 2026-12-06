-- Rollback for Phase 4 Migration: 20261129_004_phase4_exam_student_data.sql
-- Restores the exact pre-Phase-4 (Phase 3 verified) policies, constraints, and privileges.

begin;

-- ============================================================================
-- 1. REMOVE PHASE 4 MCQ RPCs & RESTORE PRE-PHASE-4 mcq_tests READ POLICY
-- ============================================================================
drop function if exists public.submit_mcq_test(text, text, jsonb, uuid[]);
drop function if exists public.get_student_mcq_tests(text);

alter table public.mcq_tests
  drop constraint if exists mcq_tests_time_limit_positive;

drop policy if exists "Approved students and admins can read mcq_tests" on public.mcq_tests;
create policy "Approved students and admins can read mcq_tests"
  on public.mcq_tests
  for select
  to authenticated
  using (public.is_admin() or public.is_approved_student());

-- ============================================================================
-- 2. REMOVE PHASE 4 CHECK CONSTRAINTS ON test_results & passpulse_marks
-- ============================================================================
alter table public.test_results
  drop constraint if exists test_results_marks_non_negative,
  drop constraint if exists test_results_total_positive,
  drop constraint if exists test_results_marks_within_total;

alter table public.passpulse_marks
  drop constraint if exists passpulse_marks_obtained_non_negative,
  drop constraint if exists passpulse_marks_total_positive,
  drop constraint if exists passpulse_marks_passing_non_negative,
  drop constraint if exists passpulse_marks_passing_within_total,
  drop constraint if exists passpulse_marks_obtained_within_total;

-- ============================================================================
-- 3. RESTORE EXACT PRE-PHASE-4 POLICIES & GRANTS
-- ============================================================================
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
        and p.profile_completed = true
        and p.approval_status = 'approved'
    )
  );

drop policy if exists "Students view own queries" on public.student_queries;
create policy "Students view own queries"
  on public.student_queries
  for select
  to authenticated
  using ((student_id = auth.uid()) or public.is_admin());

drop policy if exists "Approved students send queries" on public.student_queries;
create policy "Approved students send queries"
  on public.student_queries
  for insert
  to authenticated
  with check (
    student_id = auth.uid()
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.profile_completed = true
        and p.approval_status = 'approved'
    )
  );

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
        and p.profile_completed = true
        and p.approval_status = 'approved'
    )
  );

drop policy if exists "Admins manage holidays" on public.holidays;
drop policy if exists "Approved students and admins can read holidays" on public.holidays;

create policy "Admins can delete holidays"
  on public.holidays
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
  );

create policy "Admins can insert holidays"
  on public.holidays
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
  );

create policy "Admins can update holidays"
  on public.holidays
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
  )
  with check (
    exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
  );

create policy "Approved students and admins can read holidays"
  on public.holidays
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and (
          lower(coalesce(p.role, '')) in ('admin', 'super_admin')
          or lower(coalesce(p.approval_status, '')) = 'approved'
        )
    )
  );

drop policy if exists "Admins manage rules" on public.rules_regulations;
drop policy if exists "Approved students and admins can read rules" on public.rules_regulations;

create policy "Admins can delete rules"
  on public.rules_regulations
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
  );

create policy "Admins can insert rules"
  on public.rules_regulations
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
  );

create policy "Admins can update rules"
  on public.rules_regulations
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
  )
  with check (
    exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
  );

create policy "Approved students and admins can read rules"
  on public.rules_regulations
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and (
          lower(coalesce(p.role, '')) in ('admin', 'super_admin')
          or lower(coalesce(p.approval_status, '')) = 'approved'
        )
    )
  );

grant select on table public.passpulse_marks to anon;
grant select on table public.student_queries to anon;
grant select on table public.insider_news to anon;
grant select on table public.holidays to anon;
grant references, trigger, truncate on table public.rules_regulations to authenticated;

commit;

notify pgrst, 'reload schema';
