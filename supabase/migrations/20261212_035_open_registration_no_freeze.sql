-- Migration 035: Remove Registration Freeze Completely & Harden Public Registration / RLS
-- Safe, Additive & Idempotent

begin;

-- ============================================================================
-- 1. REMOVE ALL DATE/TIME REGISTRATION FREEZE RESTRICTIONS (OPEN 24x7)
-- ============================================================================
create or replace function public.get_registration_gate_status()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_max_students constant integer := 700;
  v_student_count integer := 0;
begin
  select count(*)::integer
  into v_student_count
  from public.profiles
  where lower(trim(coalesce(role, 'student'))) = 'student';

  return jsonb_build_object(
    'server_now', now(),
    'is_frozen', false,
    'registered_count', v_student_count,
    'max_students', v_max_students,
    'can_register', true,
    'message', 'Registration is open'
  );
end;
$$;

revoke all on function public.get_registration_gate_status() from public;
grant execute on function public.get_registration_gate_status() to anon, authenticated;

-- Neutralize trigger function so no leftover auth.users or profiles trigger can freeze registration
create or replace function public.enforce_registration_freeze_and_cap()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  return new;
end;
$$;

drop trigger if exists trg_enforce_profile_registration_gate on public.profiles;

do $$
begin
  drop trigger if exists trg_enforce_auth_signup_gate on auth.users;
exception
  when insufficient_privilege then
    null;
end $$;

create or replace function public.check_login_freeze_eligibility(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_role text;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    return jsonb_build_object('allowed', false, 'reason', 'Unauthorized');
  end if;

  select lower(trim(coalesce(role, 'student')))
  into v_role
  from public.profiles
  where id = p_user_id
  limit 1;

  if not found then
    return jsonb_build_object('allowed', false, 'reason', 'Invalid Login Details');
  end if;

  return jsonb_build_object('allowed', true, 'role', v_role);
end;
$$;

revoke all on function public.check_login_freeze_eligibility(uuid) from public;
grant execute on function public.check_login_freeze_eligibility(uuid) to authenticated;

-- Unpublish any legacy registration freeze popup notice if site_advertisements exists
do $$
begin
  if to_regclass('public.site_advertisements') is not null then
    update public.site_advertisements
    set is_published = false,
        updated_at = now()
    where id = 'ad_freeze_registration_notice';
  end if;
end $$;

-- ============================================================================
-- 2. ALLOW NULL NAME AT REGISTRATION & ENSURE PUBLIC PROFILES GRANTS / RLS
-- ============================================================================
do $$
declare
  v_col text;
  v_tbl text;
begin
  foreach v_tbl in array array['profiles', 'students'] loop
    if to_regclass('public.' || v_tbl) is not null then
      foreach v_col in array array[
        'first_name',
        'surname',
        'full_name',
        'name',
        'division',
        'batch',
        'roll_no',
        'seat_no',
        'phone'
      ] loop
        if exists (
          select 1
          from information_schema.columns c
          where c.table_schema = 'public'
            and c.table_name = v_tbl
            and c.column_name = v_col
            and c.is_nullable = 'NO'
        ) then
          execute format('alter table public.%I alter column %I drop not null', v_tbl, v_col);
        end if;
      end loop;
    end if;
  end loop;
end $$;

grant usage on schema public to anon, authenticated;
grant select, insert, update on table public.profiles to authenticated;

alter table public.profiles enable row level security;

drop policy if exists "Users can select own profile" on public.profiles;
create policy "Users can select own profile"
  on public.profiles
  for select
  to authenticated
  using (
    auth.uid() = id
    or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop policy if exists "Users can insert own profile" on public.profiles;
drop policy if exists "Users can insert own profile on signup" on public.profiles;
create policy "Users can insert own profile on signup"
  on public.profiles
  for insert
  to authenticated
  with check (
    auth.uid() is not null
    and auth.uid() = id
    and lower(trim(coalesce(role, 'student'))) = 'student'
    and lower(trim(coalesce(approval_status, 'pending'))) = 'pending'
    and coalesce(is_blocked, false) = false
  );

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- ============================================================================
-- 3. ALLOW INTERNAL SECURITY DEFINER REGISTRATION SYNC IN protect_profile_sensitive_fields()
-- ============================================================================
create or replace function public.protect_profile_sensitive_fields()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_jwt_role text := lower(trim(coalesce(auth.jwt() ->> 'role', '')));
  v_jwt_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_internal_sync boolean := current_setting('app.internal_profile_sync', true) = 'on';
  v_is_super_admin boolean := false;
  v_is_admin boolean := false;
  v_first_name text;
  v_surname text;
  v_division text;
  v_batch text;
  v_roll_no text;
  v_roll_digits text;
  v_seat_no text;
  v_phone text;
  v_student_saving boolean := false;
begin
  -- System / auth trigger / trusted internal RPC inserts
  if v_internal_sync or v_uid is null then
    if not v_internal_sync and v_jwt_role in ('anon', 'authenticated') then
      raise exception 'Authenticated user context required';
    end if;

    if tg_op = 'INSERT' and lower(trim(coalesce(new.role, 'student'))) = 'student' then
      new.license_status := coalesce(nullif(lower(trim(coalesce(new.license_status, ''))), ''), 'awaiting');
      if new.license_status not in ('awaiting', 'activated', 'deactivated') then
        new.license_status := 'awaiting';
      end if;
      if nullif(trim(coalesce(new.license_key, '')), '') is null then
        new.license_key := public.generate_unique_student_license_key();
      end if;
      if new.license_status = 'activated' then
        new.license_validity := coalesce(new.license_validity, date '2027-04-10');
      else
        new.license_validity := null;
      end if;
    end if;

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
      new.is_blocked := false;
      new.blocked_at := null;
      new.blocked_by := null;
      new.license_status := 'awaiting';
      new.license_key := public.generate_unique_student_license_key();
      new.license_validity := null;
      new.profile_completed := false;
      new.profile_locked := false;
      new.is_profile_saved := false;
      new.saved_date := null;
    else
      if nullif(trim(coalesce(new.license_key, '')), '') is null then
        new.license_key := public.generate_unique_student_license_key();
      end if;
      new.license_status := coalesce(nullif(lower(trim(coalesce(new.license_status, ''))), ''), 'awaiting');
    end if;

    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id then
      raise exception 'Profile id cannot be modified';
    end if;

    if new.created_at is distinct from old.created_at then
      raise exception 'Profile created_at cannot be modified';
    end if;

    if new.email is distinct from old.email and not v_is_super_admin then
      raise exception 'Profile email cannot be modified';
    end if;

    if (new.role is distinct from old.role) and not v_is_super_admin then
      raise exception 'Only the Super Admin can modify roles';
    end if;

    if (new.approval_status is distinct from old.approval_status) and not v_is_admin then
      raise exception 'Students cannot modify approval_status';
    end if;

    if (
      new.license_status is distinct from old.license_status
      or new.license_key is distinct from old.license_key
      or new.license_validity is distinct from old.license_validity
    ) and not v_is_admin then
      raise exception 'Only Admin can modify license status or license details';
    end if;

    if (
      coalesce(new.is_blocked, false) is distinct from coalesce(old.is_blocked, false)
      or new.blocked_at is distinct from old.blocked_at
      or new.blocked_by is distinct from old.blocked_by
    ) and not v_is_admin then
      raise exception 'Students cannot modify block status';
    end if;

    if v_is_admin and not v_is_super_admin and old.id is distinct from v_uid then
      if lower(trim(coalesce(old.role, ''))) <> 'student' then
        raise exception 'Only the Super Admin can modify administrator accounts';
      end if;
    end if;

    if not v_is_admin then
      if (new.profile_locked is distinct from old.profile_locked and coalesce(new.profile_locked, false) = false)
         or (new.is_profile_saved is distinct from old.is_profile_saved and coalesce(new.is_profile_saved, false) = false) then
        raise exception 'Only an Admin can unlock a student profile';
      end if;

      if coalesce(old.profile_locked, false) = true or coalesce(old.is_profile_saved, false) = true then
        if new.first_name is distinct from old.first_name
           or new.surname is distinct from old.surname
           or new.division is distinct from old.division
           or coalesce(new.batch, '') is distinct from coalesce(old.batch, '')
           or new.roll_no is distinct from old.roll_no
           or coalesce(new.seat_no, '') is distinct from coalesce(old.seat_no, '')
           or new.phone is distinct from old.phone
           or new.profile_completed is distinct from old.profile_completed
           or new.profile_locked is distinct from old.profile_locked
           or new.is_profile_saved is distinct from old.is_profile_saved
           or new.saved_date is distinct from old.saved_date then
          raise exception 'Your Data Is Already Saved. You Cannot Change It Again.';
        end if;
      elsif lower(trim(coalesce(old.role, ''))) = 'student' and old.id = v_uid then
        v_student_saving := (
          new.first_name is distinct from old.first_name
          or new.surname is distinct from old.surname
          or new.division is distinct from old.division
          or coalesce(new.batch, '') is distinct from coalesce(old.batch, '')
          or new.roll_no is distinct from old.roll_no
          or coalesce(new.seat_no, '') is distinct from coalesce(old.seat_no, '')
          or new.phone is distinct from old.phone
          or coalesce(new.profile_locked, false) = true
          or coalesce(new.is_profile_saved, false) = true
        );

        if v_student_saving then
          v_first_name := regexp_replace(trim(coalesce(new.first_name, '')), '\s+', ' ', 'g');
          v_surname := regexp_replace(trim(coalesce(new.surname, '')), '\s+', ' ', 'g');
          v_division := upper(trim(coalesce(new.division, '')));
          v_batch := upper(trim(coalesce(new.batch, '')));
          v_roll_no := upper(trim(coalesce(new.roll_no, '')));
          v_phone := trim(coalesce(new.phone, ''));

          if v_first_name = '' or v_surname = '' or v_division = '' or v_roll_no = '' or v_phone = '' then
            raise exception 'Please Fill All Mandatory Fields';
          end if;

          v_roll_digits := regexp_replace(v_roll_no, '\D', '', 'g');
          v_seat_no := case
            when nullif(trim(coalesce(new.seat_no, '')), '') is not null then upper(trim(new.seat_no))
            when v_roll_digits <> '' then 'FYJC_' || lpad(right(v_roll_digits, 3), 3, '0')
            else v_roll_no
          end;

          new.first_name := v_first_name;
          new.surname := v_surname;
          new.division := v_division;
          new.batch := v_batch;
          new.roll_no := v_roll_no;
          new.seat_no := v_seat_no;
          new.phone := v_phone;
          new.profile_completed := true;
          new.profile_locked := true;
          new.is_profile_saved := true;
          new.saved_date := coalesce(old.saved_date, now());
        end if;
      end if;
    end if;

    return new;
  end if;

  return new;
end;
$$;

-- ============================================================================
-- 4. RESILIENT handle_new_user() + SAFE RPC FOR PUBLIC POST-SIGNUP PROFILE SYNC
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_email text := lower(trim(coalesce(new.email, '')));
  v_full_name text := regexp_replace(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '\s+', ' ', 'g');
  v_first_name text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'first_name', '')), '');
  v_surname text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'surname', '')), '');
  v_key text;
begin
  if v_first_name is null and v_full_name <> '' then
    v_first_name := nullif(split_part(v_full_name, ' ', 1), '');
    if position(' ' in v_full_name) > 0 then
      v_surname := nullif(trim(substring(v_full_name from position(' ' in v_full_name) + 1)), '');
    end if;
  end if;

  perform set_config('app.internal_profile_sync', 'on', true);
  v_key := public.generate_unique_student_license_key();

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
        first_name = coalesce(nullif(trim(coalesce(public.profiles.first_name, '')), ''), excluded.first_name),
        surname = coalesce(nullif(trim(coalesce(public.profiles.surname, '')), ''), excluded.surname),
        updated_at = now();

  return new;
exception
  when others then
    -- Never fail auth.users signup due to a secondary profile/trigger conflict
    raise warning 'handle_new_user non-fatal error for user %: %', new.id, sqlerrm;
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

create or replace function public.ensure_student_profile_after_signup(
  p_user_id uuid,
  p_email text,
  p_first_name text default null,
  p_surname text default null
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_first_name text := nullif(trim(coalesce(p_first_name, '')), '');
  v_surname text := nullif(trim(coalesce(p_surname, '')), '');
  v_auth_created timestamptz;
  v_key text;
begin
  if p_user_id is null or v_email = '' then
    return false;
  end if;

  -- Verify the (id, email) pair legitimately exists in auth.users
  select u.created_at
  into v_auth_created
  from auth.users u
  where u.id = p_user_id
    and lower(trim(coalesce(u.email, ''))) = v_email
    and u.deleted_at is null
  limit 1;

  if not found then
    return false;
  end if;

  perform set_config('app.internal_profile_sync', 'on', true);
  v_key := public.generate_unique_student_license_key();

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
    p_user_id,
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
    coalesce(v_auth_created, now()),
    now()
  )
  on conflict (id) do update
    set first_name = coalesce(nullif(trim(coalesce(public.profiles.first_name, '')), ''), excluded.first_name),
        surname = coalesce(nullif(trim(coalesce(public.profiles.surname, '')), ''), excluded.surname),
        updated_at = now();

  return true;
exception
  when others then
    return false;
end;
$$;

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

  perform set_config('app.internal_profile_sync', 'on', true);

  for rec in
    select
      u.id,
      lower(trim(coalesce(u.email, ''))) as email,
      nullif(trim(coalesce(u.raw_user_meta_data ->> 'first_name', '')), '') as first_name,
      nullif(trim(coalesce(u.raw_user_meta_data ->> 'surname', '')), '') as surname,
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

revoke all on function public.ensure_student_profile_after_signup(uuid, text, text, text) from public;
grant execute on function public.ensure_student_profile_after_signup(uuid, text, text, text) to anon, authenticated, service_role;

grant execute on function public.check_email_already_registered(text) to anon, authenticated, service_role;

commit;

notify pgrst, 'reload schema';
