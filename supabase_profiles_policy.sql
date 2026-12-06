-- Grant table access on public.profiles to authenticated users (keep anon blocked)
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;

-- Enable RLS on public.profiles
alter table public.profiles enable row level security;

-- Helper function (SECURITY DEFINER) to check Admin / Super Admin role without RLS recursion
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

-- 1. Allow Super Admin / Admin to SELECT all profiles (all students)
drop policy if exists "Admins and Super Admins can select all profiles" on public.profiles;
create policy "Admins and Super Admins can select all profiles"
  on public.profiles
  for select
  to authenticated
  using (public.is_admin_or_super_admin());

-- 2. Allow Users to SELECT only their own profile (where auth.uid() = id)
drop policy if exists "Users can select own profile" on public.profiles;
create policy "Users can select own profile"
  on public.profiles
  for select
  to authenticated
  using (
    auth.uid() = id
    or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

-- 3. Allow New User to INSERT their own profile on Signup
drop policy if exists "Users can insert own profile on signup" on public.profiles;
create policy "Users can insert own profile on signup"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

-- 4. Allow Users to UPDATE only their own profile (where auth.uid() = id)
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Allow Super Admin / Admin to update & delete student profiles from Admin Portal
drop policy if exists "Admins and Super Admins can update profiles" on public.profiles;
create policy "Admins and Super Admins can update profiles"
  on public.profiles
  for update
  to authenticated
  using (public.is_admin_or_super_admin())
  with check (public.is_admin_or_super_admin());

drop policy if exists "Admins and Super Admins can delete profiles" on public.profiles;
create policy "Admins and Super Admins can delete profiles"
  on public.profiles
  for delete
  to authenticated
  using (public.is_admin_or_super_admin());

notify pgrst, 'reload schema';
