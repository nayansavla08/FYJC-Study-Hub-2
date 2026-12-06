-- Rollback for Phase 2 Migration: 20261129_002_phase2_database_protection.sql

begin;

-- 1. Remove Phase 2 trigger & function on public.profiles
drop trigger if exists protect_profile_sensitive_fields on public.profiles;
drop function if exists public.protect_profile_sensitive_fields();

-- 2. Restore pre-Phase-2 public.profiles policies
drop policy if exists "Admins can view all profiles" on public.profiles;
drop policy if exists "Users can insert own profile on signup" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;
drop policy if exists "Admins can update student profiles" on public.profiles;
drop policy if exists "Super Admin can update any profile" on public.profiles;
drop policy if exists "Super Admin can delete student profiles" on public.profiles;

create policy "Admins and Super Admins can delete profiles"
  on public.profiles
  for delete
  to authenticated
  using (public.is_admin_or_super_admin());

create policy "Admins and Super Admins can select all profiles"
  on public.profiles
  for select
  to authenticated
  using (public.is_admin_or_super_admin());

create policy "Admins and Super Admins can update profiles"
  on public.profiles
  for update
  to authenticated
  using (public.is_admin_or_super_admin())
  with check (public.is_admin_or_super_admin());

create policy "Admins can view all profiles"
  on public.profiles
  for select
  to authenticated
  using (public.is_admin());

create policy "Students can view own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

create policy "Students can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "Users can insert own profile on signup"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

-- 3. Restore pre-Phase-2 public.announcements policies
drop policy if exists "Admins manage announcements" on public.announcements;
drop policy if exists "Approved students view approved announcements" on public.announcements;

create policy "Admins can delete announcements"
  on public.announcements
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

create policy "Admins can insert announcements"
  on public.announcements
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

create policy "Admins can update announcements"
  on public.announcements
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

create policy "Admins manage announcements"
  on public.announcements
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Completed approved students view announcements"
  on public.announcements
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

create policy "Read approved announcements or all for admins"
  on public.announcements
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
    or (
      status = 'approved'
      and exists (
        select 1
        from public.profiles p
        where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
          and lower(coalesce(p.approval_status, '')) = 'approved'
      )
    )
  );

-- 4. Restore pre-Phase-2 public.mcq_tests policies
drop policy if exists "Admins manage mcq_tests" on public.mcq_tests;
drop policy if exists "Approved students and admins can read mcq_tests" on public.mcq_tests;

create policy "Admins can delete mcq_tests"
  on public.mcq_tests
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

create policy "Admins can insert mcq_tests"
  on public.mcq_tests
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

create policy "Admins can update mcq_tests"
  on public.mcq_tests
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

create policy "Approved students and admins can read mcq_tests"
  on public.mcq_tests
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

-- 5. Restore pre-Phase-2 public.resources & public.test_results student SELECT policies
drop policy if exists "Approved students can view resources" on public.resources;
create policy "Approved students can view resources"
  on public.resources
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

drop policy if exists "Approved students view own test results" on public.test_results;
create policy "Approved students view own test results"
  on public.test_results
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

-- 6. Restore anon SELECT grants
grant select on table public.announcements to anon;
grant select on table public.mcq_tests to anon;
grant select on table public.resources to anon;
grant select on table public.test_results to anon;

commit;

notify pgrst, 'reload schema';
