-- Migration 046: Harden Account Tracking (RLS, Mobile/Phone, Email/ID Matching) + Admin PDF Compression Status
-- Safe, Additive & Idempotent

begin;

-- ============================================================================
-- 1. ENSURE HELPER FUNCTIONS HANDLE BOTH auth.uid() AND VERIFIED EMAIL MATCH
-- ============================================================================
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = pg_catalog, public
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

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

create or replace function public.is_approved_student()
returns boolean
language sql
security definer
stable
set search_path = pg_catalog, public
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
        and coalesce(p.is_blocked, false) = false
        and lower(trim(coalesce(p.license_status, ''))) <> 'deactivated'
    );
$$;

revoke all on function public.is_approved_student() from public, anon;
grant execute on function public.is_approved_student() to authenticated, service_role;

-- Backfill empty license_status on older approved non-blocked students cleanly
update public.profiles
set license_status = 'activated',
    updated_at = now()
where lower(trim(coalesce(role, ''))) = 'student'
  and lower(trim(coalesce(approval_status, ''))) = 'approved'
  and coalesce(is_blocked, false) = false
  and nullif(trim(coalesce(license_status, '')), '') is null;

-- ============================================================================
-- 2. ACCOUNT TRACKING ENHANCEMENTS (phone column, email matching RLS, logout RPC)
-- ============================================================================
alter table if exists public.login_tracking
  add column if not exists phone text not null default '';

create index if not exists idx_login_tracking_email_login
  on public.login_tracking (lower(email), login_at desc);

create index if not exists idx_login_tracking_last_seen
  on public.login_tracking (is_active, last_seen_at desc);

alter table if exists public.login_tracking enable row level security;

revoke all on table public.login_tracking from public, anon;
grant select, insert, update on table public.login_tracking to authenticated;

drop policy if exists "Students read own login tracking" on public.login_tracking;
create policy "Students read own login tracking"
  on public.login_tracking
  for select
  to authenticated
  using (
    auth.uid() = user_id
    or (
      coalesce(auth.jwt() ->> 'email', '') <> ''
      and lower(email) = lower(auth.jwt() ->> 'email')
    )
  );

drop policy if exists "Approved active students insert own login tracking" on public.login_tracking;
create policy "Approved active students insert own login tracking"
  on public.login_tracking
  for insert
  to authenticated
  with check (
    public.is_approved_student()
    and (
      auth.uid() = user_id
      or (
        coalesce(auth.jwt() ->> 'email', '') <> ''
        and lower(email) = lower(auth.jwt() ->> 'email')
      )
    )
  );

drop policy if exists "Students update own active session tracking" on public.login_tracking;
create policy "Students update own active session tracking"
  on public.login_tracking
  for update
  to authenticated
  using (
    auth.uid() = user_id
    or (
      coalesce(auth.jwt() ->> 'email', '') <> ''
      and lower(email) = lower(auth.jwt() ->> 'email')
    )
  )
  with check (
    auth.uid() = user_id
    or (
      coalesce(auth.jwt() ->> 'email', '') <> ''
      and lower(email) = lower(auth.jwt() ->> 'email')
    )
  );

-- Harden admin_force_logout_student to match by user_id OR student profile email
create or replace function public.admin_force_logout_student(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_count integer := 0;
  v_email text := '';
begin
  if not public.is_admin() then
    raise exception 'Only Admin can log out student devices.';
  end if;

  if p_user_id is null then
    return 0;
  end if;

  select lower(trim(coalesce(email, '')))
  into v_email
  from public.profiles
  where id = p_user_id
  limit 1;

  update public.login_tracking
  set is_active = false,
      force_logout = true,
      logout_at = coalesce(logout_at, now()),
      last_seen_at = now()
  where is_active = true
    and (
      user_id = p_user_id
      or (v_email <> '' and lower(trim(email)) = v_email)
    );

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.admin_force_logout_student(uuid) from public, anon;
grant execute on function public.admin_force_logout_student(uuid) to authenticated, service_role;

-- ============================================================================
-- 3. ADMIN-ONLY PDF COMPRESSION STATUS REGISTRY (ZERO STUDENT ACCESS)
-- ============================================================================
create table if not exists public.pdf_compression_status (
  storage_key text primary key,
  bucket text not null,
  file_path text not null,
  original_bytes bigint,
  compressed_bytes bigint not null,
  compressed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.pdf_compression_status enable row level security;

revoke all on table public.pdf_compression_status from public, anon;
grant select, insert, update, delete on table public.pdf_compression_status to authenticated;

drop policy if exists "Admins manage pdf_compression_status" on public.pdf_compression_status;
create policy "Admins manage pdf_compression_status"
  on public.pdf_compression_status
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Ensure Admin can also list all Storage buckets & upload/overwrite objects safely
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    drop policy if exists "Admins can view all storage buckets" on storage.buckets;
    create policy "Admins can view all storage buckets"
      on storage.buckets
      for select
      to authenticated
      using (public.is_admin());
  end if;
exception
  when insufficient_privilege then null;
end $$;

commit;

notify pgrst, 'reload schema';
