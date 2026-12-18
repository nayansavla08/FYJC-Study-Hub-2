-- Migration 047: Complete Self-Contained Account Tracking Fix (Table + RLS + Triggers + SECURITY DEFINER RPCs)
-- Safe, Additive & Idempotent — works cleanly even if run standalone on any existing database.

begin;

-- ============================================================================
-- 1. ENSURE public.login_tracking TABLE & ALL COLUMNS / INDEXES EXIST
-- ============================================================================
create table if not exists public.login_tracking (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  email text not null default '',
  name text not null default '',
  roll_no text not null default '',
  phone text not null default '',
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

alter table public.login_tracking
  add column if not exists phone text not null default '';

create index if not exists idx_login_tracking_user_login
  on public.login_tracking (user_id, login_at desc);

create index if not exists idx_login_tracking_email_login
  on public.login_tracking (lower(email), login_at desc);

create index if not exists idx_login_tracking_active
  on public.login_tracking (user_id, is_active, last_seen_at desc);

create index if not exists idx_login_tracking_last_seen
  on public.login_tracking (is_active, last_seen_at desc);

create index if not exists idx_login_tracking_session
  on public.login_tracking (session_token);

create index if not exists idx_login_tracking_login_at
  on public.login_tracking (login_at desc);

-- ============================================================================
-- 2. ENSURE ROLE & APPROVAL HELPER FUNCTIONS WORK BY ID OR VERIFIED EMAIL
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
          and lower(trim(coalesce(p.email, ''))) = lower(trim(auth.jwt() ->> 'email'))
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
          and lower(trim(coalesce(p.email, ''))) = lower(trim(auth.jwt() ->> 'email'))
        )
      )
        and lower(trim(coalesce(p.role, ''))) = 'student'
        and lower(trim(coalesce(p.approval_status, ''))) = 'approved'
        and coalesce(p.is_blocked, false) = false
        and lower(trim(coalesce(p.license_status, ''))) not in ('deactivated', 'awaiting')
    );
$$;

revoke all on function public.is_approved_student() from public, anon;
grant execute on function public.is_approved_student() to authenticated, service_role;

-- Backfill empty license_status on older approved non-blocked students safely
update public.profiles
set license_status = 'activated',
    is_blocked = false,
    updated_at = now()
where lower(trim(coalesce(role, ''))) = 'student'
  and lower(trim(coalesce(approval_status, ''))) = 'approved'
  and coalesce(is_blocked, false) = false
  and nullif(trim(coalesce(license_status, '')), '') is null;

-- ============================================================================
-- 3. IMMUTABILITY & PERMANENT HISTORY TRIGGERS (ALLOW IP/GEO BACKFILL ONLY ONCE)
-- ============================================================================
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
    new.login_at := old.login_at;

    -- Allow enriching IP / Location only once if initially Unknown or blank
    if coalesce(nullif(trim(old.ip_address), ''), 'Unknown') = 'Unknown' then
      new.ip_address := coalesce(nullif(trim(new.ip_address), ''), old.ip_address);
    else
      new.ip_address := old.ip_address;
    end if;

    if coalesce(nullif(trim(old.location), ''), 'Unknown') in ('Unknown', 'Local Network') then
      new.location := coalesce(nullif(trim(new.location), ''), old.location);
    else
      new.location := old.location;
    end if;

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

-- ============================================================================
-- 4. ROW LEVEL SECURITY POLICIES
-- ============================================================================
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
  using (
    auth.uid() = user_id
    or (
      coalesce(auth.jwt() ->> 'email', '') <> ''
      and lower(trim(email)) = lower(trim(auth.jwt() ->> 'email'))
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
        and lower(trim(email)) = lower(trim(auth.jwt() ->> 'email'))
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
      and lower(trim(email)) = lower(trim(auth.jwt() ->> 'email'))
    )
  )
  with check (
    auth.uid() = user_id
    or (
      coalesce(auth.jwt() ->> 'email', '') <> ''
      and lower(trim(email)) = lower(trim(auth.jwt() ->> 'email'))
    )
  );

drop policy if exists "Admins update login tracking for logout" on public.login_tracking;
create policy "Admins update login tracking for logout"
  on public.login_tracking
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- 5. SECURITY DEFINER RPCS (BYPASSES RLS EDGE CASES SAFELY WITH AUTH CHECKS)
-- ============================================================================
create or replace function public.track_student_login(
  p_session_token text,
  p_device_id text default 'unknown-device',
  p_device_type text default 'Laptop',
  p_device_name text default 'Unknown Device',
  p_browser text default 'Browser',
  p_ip_address text default 'Unknown',
  p_location text default 'Unknown',
  p_name text default '',
  p_roll_no text default '',
  p_phone text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_jwt_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_prof record;
  v_existing record;
  v_now timestamptz := now();
  v_token text := trim(coalesce(p_session_token, ''));
  v_name text;
  v_roll text;
  v_phone text;
  v_email text;
  v_device_type text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Authentication required');
  end if;

  if v_token = '' then
    return jsonb_build_object('ok', false, 'error', 'Session token required');
  end if;

  select *
  into v_prof
  from public.profiles p
  where p.id = v_uid
     or (v_jwt_email <> '' and lower(trim(coalesce(p.email, ''))) = v_jwt_email)
  order by case when p.id = v_uid then 0 else 1 end
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Student profile not found');
  end if;

  if lower(trim(coalesce(v_prof.role, ''))) <> 'student'
     or lower(trim(coalesce(v_prof.approval_status, ''))) <> 'approved'
     or coalesce(v_prof.is_blocked, false) = true
     or lower(trim(coalesce(v_prof.license_status, ''))) in ('deactivated', 'awaiting') then
    return jsonb_build_object('ok', false, 'error', 'Not an approved active student');
  end if;

  select id, is_active, force_logout, logout_at
  into v_existing
  from public.login_tracking
  where session_token = v_token
  limit 1;

  if found then
    if v_existing.force_logout then
      return jsonb_build_object('ok', false, 'force_logout', true);
    end if;
    if v_existing.is_active and v_existing.logout_at is null then
      update public.login_tracking
      set last_seen_at = v_now,
          ip_address = case
            when coalesce(nullif(trim(ip_address), ''), 'Unknown') = 'Unknown'
              then coalesce(nullif(trim(p_ip_address), ''), ip_address)
            else ip_address
          end,
          location = case
            when coalesce(nullif(trim(location), ''), 'Unknown') in ('Unknown', 'Local Network')
              then coalesce(nullif(trim(p_location), ''), location)
            else location
          end
      where id = v_existing.id;

      return jsonb_build_object('ok', true, 'session_token', v_token);
    end if;
  end if;

  v_email := coalesce(nullif(lower(trim(coalesce(v_prof.email, ''))), ''), v_jwt_email);
  v_name := coalesce(
    nullif(trim(coalesce(v_prof.first_name, '') || ' ' || coalesce(v_prof.surname, '')), ''),
    nullif(trim(coalesce(v_prof.full_name, '')), ''),
    nullif(trim(coalesce(p_name, '')), ''),
    v_email,
    'Student'
  );
  v_roll := coalesce(
    nullif(trim(coalesce(v_prof.roll_no, '')), ''),
    nullif(trim(coalesce(v_prof.seat_no, '')), ''),
    trim(coalesce(p_roll_no, ''))
  );
  v_phone := coalesce(
    nullif(trim(coalesce(v_prof.phone, '')), ''),
    trim(coalesce(p_phone, ''))
  );
  v_device_type := case
    when p_device_type in ('Mobile', 'Tablet', 'Laptop') then p_device_type
    else 'Laptop'
  end;

  insert into public.login_tracking (
    user_id,
    email,
    name,
    roll_no,
    phone,
    device_id,
    session_token,
    device_type,
    device_name,
    browser,
    ip_address,
    location,
    login_at,
    last_seen_at,
    is_active,
    force_logout
  ) values (
    coalesce(v_prof.id, v_uid),
    v_email,
    v_name,
    v_roll,
    v_phone,
    coalesce(nullif(trim(p_device_id), ''), 'unknown-device'),
    v_token,
    v_device_type,
    coalesce(nullif(trim(p_device_name), ''), 'Unknown Device'),
    coalesce(nullif(trim(p_browser), ''), 'Browser'),
    coalesce(nullif(trim(p_ip_address), ''), 'Unknown'),
    coalesce(nullif(trim(p_location), ''), 'Unknown'),
    v_now,
    v_now,
    true,
    false
  );

  return jsonb_build_object('ok', true, 'session_token', v_token);
end;
$$;

revoke all on function public.track_student_login(text, text, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.track_student_login(text, text, text, text, text, text, text, text, text, text) to authenticated, service_role;

create or replace function public.track_student_heartbeat(
  p_session_token text,
  p_ip_address text default '',
  p_location text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_jwt_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_row record;
  v_now timestamptz := now();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'force_logout', false);
  end if;

  if not public.is_approved_student() then
    return jsonb_build_object('ok', false, 'force_logout', true);
  end if;

  select id, user_id, email, is_active, force_logout, logout_at
  into v_row
  from public.login_tracking
  where session_token = trim(coalesce(p_session_token, ''))
    and (
      user_id = v_uid
      or (v_jwt_email <> '' and lower(trim(email)) = v_jwt_email)
      or exists (
        select 1 from public.profiles p
        where p.id = login_tracking.user_id
          and (p.id = v_uid or (v_jwt_email <> '' and lower(trim(p.email)) = v_jwt_email))
      )
    )
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'force_logout', false);
  end if;

  if v_row.force_logout then
    return jsonb_build_object('ok', false, 'force_logout', true);
  end if;

  if not v_row.is_active or v_row.logout_at is not null then
    return jsonb_build_object('ok', false, 'force_logout', false);
  end if;

  update public.login_tracking
  set last_seen_at = v_now,
      ip_address = case
        when coalesce(nullif(trim(ip_address), ''), 'Unknown') = 'Unknown'
             and nullif(trim(coalesce(p_ip_address, '')), '') is not null
          then trim(p_ip_address)
        else ip_address
      end,
      location = case
        when coalesce(nullif(trim(location), ''), 'Unknown') in ('Unknown', 'Local Network')
             and nullif(trim(coalesce(p_location, '')), '') is not null
             and trim(p_location) <> 'Unknown'
          then trim(p_location)
        else location
      end
  where id = v_row.id;

  return jsonb_build_object('ok', true, 'force_logout', false);
end;
$$;

revoke all on function public.track_student_heartbeat(text, text, text) from public, anon;
grant execute on function public.track_student_heartbeat(text, text, text) to authenticated, service_role;

create or replace function public.track_student_logout(
  p_session_token text default '',
  p_device_id text default ''
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_jwt_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_token text := trim(coalesce(p_session_token, ''));
  v_dev text := trim(coalesce(p_device_id, ''));
  v_now timestamptz := now();
begin
  if v_uid is null then
    return false;
  end if;

  update public.login_tracking
  set is_active = false,
      logout_at = coalesce(logout_at, v_now),
      last_seen_at = v_now
  where is_active = true
    and (
      user_id = v_uid
      or (v_jwt_email <> '' and lower(trim(email)) = v_jwt_email)
      or exists (
        select 1 from public.profiles p
        where p.id = login_tracking.user_id
          and (p.id = v_uid or (v_jwt_email <> '' and lower(trim(p.email)) = v_jwt_email))
      )
    )
    and (
      (v_token <> '' and session_token = v_token)
      or (v_token = '' and v_dev <> '' and device_id = v_dev)
      or (v_token = '' and v_dev = '')
    );

  return true;
end;
$$;

revoke all on function public.track_student_logout(text, text) from public, anon;
grant execute on function public.track_student_logout(text, text) to authenticated, service_role;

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

create or replace function public.admin_get_account_tracking()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_students jsonb;
  v_logs jsonb;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin access required.';
  end if;

  select coalesce(jsonb_agg(to_jsonb(p) order by p.created_at desc), '[]'::jsonb)
  into v_students
  from public.profiles p
  where lower(trim(coalesce(p.role, ''))) = 'student'
    and lower(trim(coalesce(p.approval_status, ''))) = 'approved'
    and coalesce(p.is_blocked, false) = false
    and lower(trim(coalesce(p.license_status, ''))) not in ('deactivated', 'awaiting');

  select coalesce(jsonb_agg(to_jsonb(l) order by l.login_at desc), '[]'::jsonb)
  into v_logs
  from (
    select *
    from public.login_tracking
    order by login_at desc
    limit 5000
  ) l;

  return jsonb_build_object(
    'ok', true,
    'students', v_students,
    'logs', v_logs,
    'server_now', now()
  );
end;
$$;

revoke all on function public.admin_get_account_tracking() from public, anon;
grant execute on function public.admin_get_account_tracking() to authenticated, service_role;

-- ============================================================================
-- 6. ENABLE SUPABASE REALTIME FOR login_tracking
-- ============================================================================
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
