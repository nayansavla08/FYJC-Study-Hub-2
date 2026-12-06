-- Phase 1 Migration: Authentication and Access Control (Fail-Closed Role & Approval Verification)
-- Reversible via 20261129_001_phase1_auth_access_control.rollback.sql
-- Safe: Does NOT delete existing tables, records, users, or storage objects.

begin;

-- 1. Ensure anon has zero table privileges on public.profiles; keep RLS enabled
revoke all on table public.profiles from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;
alter table public.profiles enable row level security;

-- 2. Harden SECURITY DEFINER role verification helper (fail-closed: requires auth.uid() and explicit valid role)
create or replace function public.is_admin_or_super_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select
    auth.uid() is not null
    and exists (
      select 1
      from public.profiles p
      where (
        p.id = auth.uid()
        or (
          coalesce(auth.jwt() ->> 'email', '') <> ''
          and lower(p.email) = lower(auth.jwt() ->> 'email')
        )
      )
        and lower(trim(coalesce(p.role, ''))) in ('admin', 'super_admin')
    );
$$;

revoke all on function public.is_admin_or_super_admin() from public;
revoke all on function public.is_admin_or_super_admin() from anon;
grant execute on function public.is_admin_or_super_admin() to authenticated;

-- 3. Add explicit fail-closed role & student approval verification helpers
create or replace function public.current_app_role()
returns text
language sql
security definer
stable
set search_path = public
as $$
  select case
    when auth.uid() is null then null
    else (
      select case
        when lower(trim(coalesce(p.role, ''))) in ('super_admin', 'admin', 'student')
          then lower(trim(p.role))
        else null
      end
      from public.profiles p
      where p.id = auth.uid()
         or (
           coalesce(auth.jwt() ->> 'email', '') <> ''
           and lower(p.email) = lower(auth.jwt() ->> 'email')
         )
      order by case when p.id = auth.uid() then 0 else 1 end
      limit 1
    )
  end;
$$;

revoke all on function public.current_app_role() from public;
revoke all on function public.current_app_role() from anon;
grant execute on function public.current_app_role() to authenticated;

create or replace function public.is_approved_student()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select
    auth.uid() is not null
    and exists (
      select 1
      from public.profiles p
      where (
        p.id = auth.uid()
        or (
          coalesce(auth.jwt() ->> 'email', '') <> ''
          and lower(p.email) = lower(auth.jwt() ->> 'email')
        )
      )
        and lower(trim(coalesce(p.role, ''))) = 'student'
        and lower(trim(coalesce(p.approval_status, ''))) = 'approved'
    );
$$;

revoke all on function public.is_approved_student() from public;
revoke all on function public.is_approved_student() from anon;
grant execute on function public.is_approved_student() to authenticated;

-- 4. Ensure own-profile SELECT policy requires authenticated auth.uid() and non-empty email match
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

-- 5. Enforce valid role and approval_status values on new/updated rows without breaking legacy rows
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_valid_role_chk'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_valid_role_chk
      check (lower(trim(coalesce(role, ''))) in ('student', 'admin', 'super_admin'))
      not valid;
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_valid_approval_status_chk'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_valid_approval_status_chk
      check (
        approval_status is null
        or lower(trim(approval_status)) in ('pending', 'approved', 'rejected')
      )
      not valid;
  end if;
end;
$$;

commit;

notify pgrst, 'reload schema';
