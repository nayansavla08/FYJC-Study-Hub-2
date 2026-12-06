-- Rollback for Phase 1 Migration: 20261129_001_phase1_auth_access_control.sql

begin;

alter table public.profiles drop constraint if exists profiles_valid_approval_status_chk;
alter table public.profiles drop constraint if exists profiles_valid_role_chk;

drop policy if exists "Users can select own profile" on public.profiles;
create policy "Users can select own profile"
  on public.profiles
  for select
  to authenticated
  using (
    auth.uid() = id
    or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop function if exists public.is_approved_student();
drop function if exists public.current_app_role();

create or replace function public.is_admin_or_super_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where (
      p.id = auth.uid()
      or lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
      and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
  );
$$;

revoke all on function public.is_admin_or_super_admin() from public;
grant execute on function public.is_admin_or_super_admin() to authenticated;

commit;

notify pgrst, 'reload schema';
