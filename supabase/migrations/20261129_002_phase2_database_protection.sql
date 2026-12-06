-- Phase 2 Migration: Database Protection & Role Separation
-- Reversible via 20261129_002_phase2_database_protection.rollback.sql
-- Preserves existing functions:
--   public.handle_new_user(), public.is_admin(), public.is_registered_super_admin(),
--   public.protect_profile_role(), public.validate_student_profile(), public.set_student_approval()
-- Preserves existing table: public.student_approval_audit

begin;

-- ============================================================================
-- 1. REVOKE UNNECESSARY ANON PRIVILEGES (DEFENSE-IN-DEPTH)
-- ============================================================================
revoke all on table public.announcements from anon;
revoke all on table public.mcq_tests from anon;
revoke all on table public.resources from anon;
revoke all on table public.test_results from anon;

-- Ensure RLS remains enabled on all protected tables
alter table public.profiles enable row level security;
alter table public.announcements enable row level security;
alter table public.mcq_tests enable row level security;
alter table public.resources enable row level security;
alter table public.test_results enable row level security;

-- ============================================================================
-- 2. TRIGGER FUNCTION: PROTECT SENSITIVE PROFILE FIELDS ON INSERT & UPDATE
-- Runs alongside existing protect_profile_role() and validate_student_profile().
-- Trigger order on UPDATE:
--   1. protect_profile_role            (existing)
--   2. protect_profile_sensitive_fields (added here)
--   3. validate_student_profile        (existing)
-- ============================================================================
create or replace function public.protect_profile_sensitive_fields()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_jwt_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_is_super_admin boolean := false;
  v_is_admin boolean := false;
begin
  -- Allow internal system triggers (e.g. handle_new_user) and SQL Editor / service_role
  if v_uid is null then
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
    end if;

    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- Immutable identifiers / audit timestamps for all client updates
    if new.id is distinct from old.id then
      raise exception 'Profile id cannot be modified';
    end if;

    if new.created_at is distinct from old.created_at then
      raise exception 'Profile created_at cannot be modified';
    end if;

    -- Email cannot be altered via client API except by registered Super Admin
    if new.email is distinct from old.email and not v_is_super_admin then
      raise exception 'Profile email cannot be modified';
    end if;

    -- Protect approval_status against student self-approval and non-student tampering
    if new.approval_status is distinct from old.approval_status then
      if not v_is_admin then
        raise exception 'Students cannot modify approval_status';
      end if;

      if lower(trim(coalesce(old.role, ''))) <> 'student' and not v_is_super_admin then
        raise exception 'Only the Super Admin can change non-student approval status';
      end if;
    end if;

    -- Prevent ordinary admins from altering another admin or super_admin profile
    if v_is_admin and not v_is_super_admin and old.id is distinct from v_uid then
      if lower(trim(coalesce(old.role, ''))) <> 'student' then
        raise exception 'Only the Super Admin can modify administrator accounts';
      end if;
    end if;

    return new;
  end if;

  return new;
end;
$$;

revoke all on function public.protect_profile_sensitive_fields() from public;
revoke all on function public.protect_profile_sensitive_fields() from anon;

drop trigger if exists protect_profile_sensitive_fields on public.profiles;
create trigger protect_profile_sensitive_fields
  before insert or update on public.profiles
  for each row
  execute function public.protect_profile_sensitive_fields();

-- ============================================================================
-- 3. CLEAN & STANDARDIZE public.profiles RLS POLICIES
-- ============================================================================
drop policy if exists "Admins and Super Admins can delete profiles" on public.profiles;
drop policy if exists "Admins and Super Admins can select all profiles" on public.profiles;
drop policy if exists "Admins and Super Admins can update profiles" on public.profiles;
drop policy if exists "Admins can view all profiles" on public.profiles;
drop policy if exists "Students can update own profile" on public.profiles;
drop policy if exists "Students can view own profile" on public.profiles;
drop policy if exists "Users can insert own profile on signup" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;

-- SELECT:
drop policy if exists "Users can select own profile" on public.profiles;
create policy "Users can select own profile"
  on public.profiles
  for select
  to authenticated
  using (
    auth.uid() is not null
    and (
      auth.uid() = id
      or (
        coalesce(auth.jwt() ->> 'email', '') <> ''
        and lower(email) = lower(auth.jwt() ->> 'email')
      )
    )
  );

create policy "Admins can view all profiles"
  on public.profiles
  for select
  to authenticated
  using (public.is_admin());

-- INSERT:
create policy "Users can insert own profile on signup"
  on public.profiles
  for insert
  to authenticated
  with check (
    auth.uid() is not null
    and auth.uid() = id
    and lower(trim(coalesce(role, 'student'))) = 'student'
    and lower(trim(coalesce(approval_status, 'pending'))) = 'pending'
    and (
      coalesce(auth.jwt() ->> 'email', '') = ''
      or lower(email) = lower(auth.jwt() ->> 'email')
    )
  );

-- UPDATE:
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() is not null and auth.uid() = id)
  with check (auth.uid() is not null and auth.uid() = id);

create policy "Admins can update student profiles"
  on public.profiles
  for update
  to authenticated
  using (
    public.is_admin()
    and lower(trim(coalesce(role, ''))) = 'student'
  )
  with check (
    public.is_admin()
    and lower(trim(coalesce(role, ''))) = 'student'
  );

create policy "Super Admin can update any profile"
  on public.profiles
  for update
  to authenticated
  using (public.is_registered_super_admin())
  with check (public.is_registered_super_admin());

-- DELETE:
create policy "Super Admin can delete student profiles"
  on public.profiles
  for delete
  to authenticated
  using (
    public.is_registered_super_admin()
    and id <> auth.uid()
    and lower(trim(coalesce(role, ''))) <> 'super_admin'
  );

-- ============================================================================
-- 4. FIX & STANDARDIZE public.announcements RLS POLICIES
-- ============================================================================
drop policy if exists "Completed approved students view announcements" on public.announcements;
drop policy if exists "Read approved announcements or all for admins" on public.announcements;
drop policy if exists "Admins can delete announcements" on public.announcements;
drop policy if exists "Admins can insert announcements" on public.announcements;
drop policy if exists "Admins can update announcements" on public.announcements;
drop policy if exists "Admins manage announcements" on public.announcements;

create policy "Admins manage announcements"
  on public.announcements
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Approved students view approved announcements"
  on public.announcements
  for select
  to authenticated
  using (
    status = 'approved'
    and public.is_approved_student()
  );

-- ============================================================================
-- 5. STANDARDIZE public.mcq_tests RLS POLICIES
-- ============================================================================
drop policy if exists "Admins can delete mcq_tests" on public.mcq_tests;
drop policy if exists "Admins can insert mcq_tests" on public.mcq_tests;
drop policy if exists "Admins can update mcq_tests" on public.mcq_tests;
drop policy if exists "Approved students and admins can read mcq_tests" on public.mcq_tests;
drop policy if exists "Admins manage mcq_tests" on public.mcq_tests;

create policy "Admins manage mcq_tests"
  on public.mcq_tests
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Approved students and admins can read mcq_tests"
  on public.mcq_tests
  for select
  to authenticated
  using (
    public.is_admin()
    or public.is_approved_student()
  );

-- ============================================================================
-- 6. HARDEN public.resources & public.test_results STUDENT READ POLICIES
-- ============================================================================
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
        and lower(trim(coalesce(p.role, ''))) = 'student'
        and p.profile_completed = true
        and lower(trim(coalesce(p.approval_status, ''))) = 'approved'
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
        and lower(trim(coalesce(p.role, ''))) = 'student'
        and p.profile_completed = true
        and lower(trim(coalesce(p.approval_status, ''))) = 'approved'
    )
  );

commit;

notify pgrst, 'reload schema';
