-- Migration 045: Admin Account Tracking System (public.login_tracking)
-- Safe, Additive & Idempotent
-- Tracks login/logout sessions for Approved & Active students with permanent history,
-- live Realtime sync, strict row-level security, and Admin "Logout All Devices" enforcement.

begin;

-- 1. Create public.login_tracking table
create table if not exists public.login_tracking (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  email text not null default '',
  name text not null default '',
  roll_no text not null default '',
  device_id text not null default '',
  session_token text not null default '',
  device_type text not null default 'Laptop',
  device_name text not null default '',
  browser text not null default '',
  ip_address text not null default '',
  location text not null default '',
  login_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  logout_at timestamptz,
  is_active boolean not null default true,
  force_logout boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_login_tracking_user_login
  on public.login_tracking (user_id, login_at desc);

create index if not exists idx_login_tracking_active
  on public.login_tracking (user_id, is_active, last_seen_at desc);

create index if not exists idx_login_tracking_session
  on public.login_tracking (user_id, session_token);

create index if not exists idx_login_tracking_login_at
  on public.login_tracking (login_at desc);

-- 2. Prevent ANY deletion of historical login/logout tracking records
create or replace function public.prevent_login_tracking_delete()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  raise exception 'Deletion of login_tracking history is disabled. Records are permanent.';
end;
$$;

drop trigger if exists trg_prevent_login_tracking_delete on public.login_tracking;
create trigger trg_prevent_login_tracking_delete
  before delete on public.login_tracking
  for each row
  execute function public.prevent_login_tracking_delete();

-- 3. Protect immutable audit columns and admin force_logout state on student updates
create or replace function public.protect_login_tracking_columns()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if not public.is_admin() then
    new.user_id := old.user_id;
    new.email := old.email;
    new.device_id := old.device_id;
    new.session_token := old.session_token;
    new.device_type := old.device_type;
    new.device_name := old.device_name;
    new.browser := old.browser;
    new.ip_address := old.ip_address;
    new.location := old.location;
    new.login_at := old.login_at;
    if old.force_logout = true then
      new.force_logout := true;
      new.is_active := false;
      new.logout_at := coalesce(old.logout_at, now());
    elsif old.is_active = false then
      new.is_active := false;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_login_tracking_columns on public.login_tracking;
create trigger trg_protect_login_tracking_columns
  before update on public.login_tracking
  for each row
  execute function public.protect_login_tracking_columns();

-- 4. Enable Row Level Security (Admins read/force-logout all; Students write/read own only)
alter table public.login_tracking enable row level security;

revoke all on table public.login_tracking from public, anon;
grant select, insert, update on table public.login_tracking to authenticated;

drop policy if exists "Admins read all login tracking" on public.login_tracking;
create policy "Admins read all login tracking"
  on public.login_tracking
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Students read own login tracking" on public.login_tracking;
create policy "Students read own login tracking"
  on public.login_tracking
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Approved active students insert own login tracking" on public.login_tracking;
create policy "Approved active students insert own login tracking"
  on public.login_tracking
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.is_approved_student()
  );

drop policy if exists "Students update own active session tracking" on public.login_tracking;
create policy "Students update own active session tracking"
  on public.login_tracking
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Admins update login tracking for logout" on public.login_tracking;
create policy "Admins update login tracking for logout"
  on public.login_tracking
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 5. Admin RPC to immediately log out all active devices for a student
create or replace function public.admin_force_logout_student(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_count integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only Admin can log out student devices.';
  end if;

  if p_user_id is null then
    return 0;
  end if;

  update public.login_tracking
  set is_active = false,
      force_logout = true,
      logout_at = coalesce(logout_at, now()),
      last_seen_at = now()
  where user_id = p_user_id
    and is_active = true;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.admin_force_logout_student(uuid) from public, anon;
grant execute on function public.admin_force_logout_student(uuid) to authenticated, service_role;

-- 6. Enable Supabase Realtime so Admin live tracking & student force-logout trigger instantly
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'login_tracking'
     ) then
    alter publication supabase_realtime add table public.login_tracking;
  end if;
exception
  when insufficient_privilege or undefined_object or duplicate_object then
    null;
end $$;

commit;

notify pgrst, 'reload schema';
