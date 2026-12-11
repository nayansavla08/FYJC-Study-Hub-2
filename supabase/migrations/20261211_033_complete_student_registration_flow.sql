-- Migration 033: Complete Student Registration Flow (Pre-Verification Visibility, One Email = One Account, Open Registration Cap)
-- Safe, Additive & Idempotent

begin;

-- ============================================================================
-- 1. OPEN REGISTRATION WHILE PRESERVING 700-STUDENT CAP & NORMAL LOGIN
-- ============================================================================
create or replace function public.get_registration_gate_status()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_freeze_until constant timestamptz := timestamptz '2026-12-10 00:00:00+05:30';
  v_max_students constant integer := 700;
  v_is_frozen boolean;
  v_student_count integer := 0;
  v_can_register boolean;
  v_message text := '';
begin
  v_is_frozen := now() < v_freeze_until;

  select count(*)::integer
  into v_student_count
  from public.profiles
  where lower(trim(coalesce(role, 'student'))) = 'student';

  if v_is_frozen then
    v_can_register := false;
    v_message := 'Registration is closed';
  elsif v_student_count >= v_max_students then
    v_can_register := false;
    v_message := 'Registration Closed. 700 Seats Full.';
  else
    v_can_register := true;
    v_message := 'Registration is open';
  end if;

  return jsonb_build_object(
    'server_now', now(),
    'freeze_until', v_freeze_until,
    'is_frozen', v_is_frozen,
    'registered_count', v_student_count,
    'max_students', v_max_students,
    'can_register', v_can_register,
    'message', v_message
  );
end;
$$;

revoke all on function public.get_registration_gate_status() from public;
grant execute on function public.get_registration_gate_status() to anon, authenticated;

create or replace function public.enforce_registration_freeze_and_cap()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_freeze_until constant timestamptz := timestamptz '2026-12-10 00:00:00+05:30';
  v_max_students constant integer := 700;
  v_role text := 'student';
  v_student_count integer := 0;
begin
  if tg_table_schema = 'public' and tg_table_name = 'profiles' then
    v_role := lower(trim(coalesce(new.role, 'student')));
  elsif tg_table_schema = 'auth' and tg_table_name = 'users' then
    v_role := lower(trim(coalesce(new.raw_app_meta_data ->> 'role', new.raw_user_meta_data ->> 'role', 'student')));
  end if;

  if v_role in ('admin', 'super_admin') then
    return new;
  end if;

  if now() < v_freeze_until then
    raise exception 'Registration is closed' using errcode = 'P0001';
  end if;

  select count(*)::integer
  into v_student_count
  from public.profiles
  where lower(trim(coalesce(role, 'student'))) = 'student';

  if v_student_count >= v_max_students then
    raise exception 'Registration Closed. 700 Seats Full.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create or replace function public.check_login_freeze_eligibility(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_freeze_until constant timestamptz := timestamptz '2026-12-10 00:00:00+05:30';
  v_freeze_started constant timestamptz := timestamptz '2026-12-09 14:40:00+05:30';
  v_role text;
  v_created_at timestamptz;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    return jsonb_build_object('allowed', false, 'reason', 'Unauthorized');
  end if;

  select lower(trim(coalesce(role, 'student'))), created_at
  into v_role, v_created_at
  from public.profiles
  where id = p_user_id
  limit 1;

  if not found then
    return jsonb_build_object('allowed', false, 'reason', 'Invalid Login Details');
  end if;

  if v_role in ('admin', 'super_admin') then
    return jsonb_build_object('allowed', true, 'role', v_role);
  end if;

  if now() < v_freeze_until and v_created_at > v_freeze_started then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'Registration is closed. Only existing registered student and Admin can login.'
    );
  end if;

  return jsonb_build_object('allowed', true, 'role', v_role);
end;
$$;

revoke all on function public.check_login_freeze_eligibility(uuid) from public;
grant execute on function public.check_login_freeze_eligibility(uuid) to authenticated;

-- Expire legacy freeze notice popup so it does not display after registration opens
update public.site_advertisements
set is_published = false,
    expires_at = timestamptz '2026-12-10 00:00:00+05:30',
    updated_at = now()
where id = 'ad_freeze_registration_notice';

-- ============================================================================
-- 2. ONE EMAIL ID = ONE ACCOUNT ONLY CHECK RPC
-- ============================================================================
create or replace function public.check_email_already_registered(p_email text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if v_email = '' then
    return false;
  end if;

  if exists (
    select 1
    from public.profiles p
    where lower(trim(coalesce(p.email, ''))) = v_email
  ) then
    return true;
  end if;

  if exists (
    select 1
    from auth.users u
    where lower(trim(coalesce(u.email, ''))) = v_email
      and u.deleted_at is null
  ) then
    return true;
  end if;

  return false;
end;
$$;

revoke all on function public.check_email_already_registered(text) from public;
grant execute on function public.check_email_already_registered(text) to anon, authenticated, service_role;

-- ============================================================================
-- 3. ENSURE PROFILE ENTRY IS CREATED IMMEDIATELY ON SIGNUP (BEFORE EMAIL VERIFY)
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_email text := lower(trim(coalesce(new.email, '')));
  v_first_name text := trim(coalesce(new.raw_user_meta_data ->> 'first_name', ''));
  v_surname text := trim(coalesce(new.raw_user_meta_data ->> 'surname', ''));
  v_key text := public.generate_unique_student_license_key();
begin
  insert into public.profiles (
    id,
    email,
    first_name,
    surname,
    division,
    batch,
    roll_no,
    seat_no,
    phone,
    role,
    approval_status,
    is_blocked,
    license_status,
    license_key,
    license_validity,
    profile_completed,
    profile_locked,
    is_profile_saved,
    created_at,
    updated_at
  )
  values (
    new.id,
    v_email,
    v_first_name,
    v_surname,
    '',
    '',
    '',
    '',
    '',
    'student',
    'pending',
    false,
    'awaiting',
    v_key,
    null,
    false,
    false,
    false,
    coalesce(new.created_at, now()),
    now()
  )
  on conflict (id) do update
    set email = excluded.email,
        updated_at = now();

  return new;
end;
$$;

do $$
begin
  drop trigger if exists on_auth_user_created on auth.users;
  create trigger on_auth_user_created
    after insert on auth.users
    for each row
    execute function public.handle_new_user();
exception
  when insufficient_privilege then
    null;
end $$;

-- ============================================================================
-- 4. ADMIN HELPER RPC TO SYNC ANY UNVERIFIED AUTH USERS MISSING A PROFILE ROW
-- ============================================================================
create or replace function public.sync_missing_student_profiles()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_inserted integer := 0;
  rec record;
begin
  if auth.uid() is null or not public.is_admin() then
    return 0;
  end if;

  for rec in
    select
      u.id,
      lower(trim(coalesce(u.email, ''))) as email,
      trim(coalesce(u.raw_user_meta_data ->> 'first_name', '')) as first_name,
      trim(coalesce(u.raw_user_meta_data ->> 'surname', '')) as surname,
      coalesce(u.created_at, now()) as created_at
    from auth.users u
    where u.deleted_at is null
      and coalesce(u.email, '') <> ''
      and not exists (
        select 1 from public.profiles p where p.id = u.id
      )
      and lower(trim(coalesce(u.raw_app_meta_data ->> 'role', u.raw_user_meta_data ->> 'role', 'student'))) = 'student'
  loop
    insert into public.profiles (
      id,
      email,
      first_name,
      surname,
      division,
      batch,
      roll_no,
      seat_no,
      phone,
      role,
      approval_status,
      is_blocked,
      license_status,
      license_key,
      license_validity,
      profile_completed,
      profile_locked,
      is_profile_saved,
      created_at,
      updated_at
    )
    values (
      rec.id,
      rec.email,
      rec.first_name,
      rec.surname,
      '',
      '',
      '',
      '',
      '',
      'student',
      'pending',
      false,
      'awaiting',
      public.generate_unique_student_license_key(),
      null,
      false,
      false,
      false,
      rec.created_at,
      now()
    )
    on conflict (id) do nothing;
    v_inserted := v_inserted + 1;
  end loop;

  return v_inserted;
end;
$$;

revoke all on function public.sync_missing_student_profiles() from public, anon;
grant execute on function public.sync_missing_student_profiles() to authenticated, service_role;

-- Backfill any currently unconfirmed / unlinked auth.users rows cleanly
do $$
declare
  rec record;
begin
  for rec in
    select
      u.id,
      lower(trim(coalesce(u.email, ''))) as email,
      trim(coalesce(u.raw_user_meta_data ->> 'first_name', '')) as first_name,
      trim(coalesce(u.raw_user_meta_data ->> 'surname', '')) as surname,
      coalesce(u.created_at, now()) as created_at
    from auth.users u
    where u.deleted_at is null
      and coalesce(u.email, '') <> ''
      and not exists (
        select 1 from public.profiles p where p.id = u.id
      )
      and lower(trim(coalesce(u.raw_app_meta_data ->> 'role', u.raw_user_meta_data ->> 'role', 'student'))) = 'student'
  loop
    insert into public.profiles (
      id,
      email,
      first_name,
      surname,
      division,
      batch,
      roll_no,
      seat_no,
      phone,
      role,
      approval_status,
      is_blocked,
      license_status,
      license_key,
      license_validity,
      profile_completed,
      profile_locked,
      is_profile_saved,
      created_at,
      updated_at
    )
    values (
      rec.id,
      rec.email,
      rec.first_name,
      rec.surname,
      '',
      '',
      '',
      '',
      '',
      'student',
      'pending',
      false,
      'awaiting',
      public.generate_unique_student_license_key(),
      null,
      false,
      false,
      false,
      rec.created_at,
      now()
    )
    on conflict (id) do nothing;
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';
