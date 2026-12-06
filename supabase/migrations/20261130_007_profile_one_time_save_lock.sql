-- Phase 7 Migration: My Profile 5-Field Mandatory Layout, Roll Number Uniqueness, One-Time Save & Lock
-- Safe & Idempotent: Preserves all existing profiles and data.
-- Reversible via 20261130_007_profile_one_time_save_lock.rollback.sql

begin;

-- ============================================================================
-- 1. ENSURE ALL REQUIRED PROFILE COLUMNS EXIST ON public.profiles
-- ============================================================================
alter table public.profiles
  add column if not exists first_name text default '',
  add column if not exists surname text default '',
  add column if not exists division text default '',
  add column if not exists roll_no text default '',
  add column if not exists phone text default '',
  add column if not exists profile_completed boolean not null default false,
  add column if not exists profile_locked boolean not null default false,
  add column if not exists is_profile_saved boolean not null default false,
  add column if not exists saved_date timestamptz;

-- Backfill is_profile_saved / saved_date for profiles already locked prior to this migration
update public.profiles
set
  is_profile_saved = true,
  saved_date = coalesce(saved_date, updated_at, created_at, now())
where profile_locked = true
  and (is_profile_saved = false or saved_date is null);

-- Enforce unique roll_no across students when non-empty (only if legacy data has no conflict)
do $$
begin
  if not exists (
    select 1
    from public.profiles
    where lower(trim(coalesce(role, ''))) = 'student'
      and nullif(trim(coalesce(roll_no, '')), '') is not null
    group by trim(roll_no)
    having count(*) > 1
  ) then
    create unique index if not exists profiles_unique_student_roll_no_idx
      on public.profiles (trim(roll_no))
      where lower(trim(coalesce(role, ''))) = 'student'
        and nullif(trim(coalesce(roll_no, '')), '') is not null;
  end if;
end $$;

-- ============================================================================
-- 2. CLEAN & EXPLICIT RLS POLICIES ON public.profiles
--    - Student can INSERT own profile only once on signup
--    - Student can SELECT own profile
--    - Student can UPDATE own profile ONLY while not yet saved/locked
--    - Admins can READ all profiles; Super Admin can EDIT/UNLOCK/DELETE students
-- ============================================================================
alter table public.profiles enable row level security;
revoke all on table public.profiles from public, anon;
grant select, insert, update, delete on table public.profiles to authenticated;

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (
    auth.uid() is not null
    and auth.uid() = id
    and coalesce(profile_locked, false) = false
    and coalesce(is_profile_saved, false) = false
  )
  with check (
    auth.uid() is not null
    and auth.uid() = id
  );

-- ============================================================================
-- 3. HARDEN PROFILE TRIGGER: VALIDATE 5 MANDATORY FIELDS + LOCK AFTER FIRST SAVE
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
  v_is_super_admin boolean := false;
  v_is_admin boolean := false;
  v_first_name text;
  v_surname text;
  v_division text;
  v_roll_no text;
  v_phone text;
  v_student_saving boolean := false;
begin
  -- Allow trusted internal triggers (e.g. handle_new_user) and SQL Editor / service_role
  if v_uid is null then
    if v_jwt_role in ('anon', 'authenticated') then
      raise exception 'Authenticated user context required';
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
      new.profile_locked := false;
      new.is_profile_saved := false;
      new.saved_date := null;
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

    if new.approval_status is distinct from old.approval_status then
      if not v_is_super_admin then
        if not v_is_admin then
          raise exception 'Students cannot modify approval_status';
        end if;
        raise exception 'Only the registered Super Admin can modify approval_status';
      end if;
    end if;

    if v_is_admin and not v_is_super_admin and old.id is distinct from v_uid then
      if lower(trim(coalesce(old.role, ''))) <> 'student' then
        raise exception 'Only the Super Admin can modify administrator accounts';
      end if;
    end if;

    -- One-time profile save & lock enforcement for non-Super-Admin callers
    if not v_is_super_admin then
      if (new.profile_locked is distinct from old.profile_locked and coalesce(new.profile_locked, false) = false)
         or (new.is_profile_saved is distinct from old.is_profile_saved and coalesce(new.is_profile_saved, false) = false) then
        raise exception 'Only the Super Admin can unlock a student profile';
      end if;

      if coalesce(old.profile_locked, false) = true or coalesce(old.is_profile_saved, false) = true then
        if new.first_name is distinct from old.first_name
           or new.surname is distinct from old.surname
           or new.division is distinct from old.division
           or new.roll_no is distinct from old.roll_no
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
          or new.roll_no is distinct from old.roll_no
          or new.phone is distinct from old.phone
          or coalesce(new.profile_locked, false) = true
          or coalesce(new.is_profile_saved, false) = true
        );

        if v_student_saving then
          v_first_name := trim(coalesce(new.first_name, ''));
          v_surname := trim(coalesce(new.surname, ''));
          v_division := upper(trim(coalesce(new.division, '')));
          v_roll_no := trim(coalesce(new.roll_no, ''));
          v_phone := trim(coalesce(new.phone, ''));

          if v_first_name = '' or v_surname = '' or v_division = '' or v_roll_no = '' or v_phone = '' then
            raise exception 'Please Fill All Mandatory Fields';
          end if;

          if v_first_name !~ '^[A-Za-z]{2,}$' then
            raise exception 'Student Name must contain only alphabets and at least 2 characters';
          end if;

          if v_surname !~ '^[A-Za-z]{2,}$' then
            raise exception 'Student Surname must contain only alphabets and at least 2 characters';
          end if;

          if v_division not in ('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I') then
            raise exception 'Please select a valid Division (A to I)';
          end if;

          if v_roll_no !~ '^[0-9]+$' then
            raise exception 'Roll Number must contain only numbers';
          end if;

          if v_phone !~ '^[6-9][0-9]{9}$' then
            raise exception 'Please Enter Valid 10 Digit Phone Number';
          end if;

          perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('roll:' || v_roll_no));

          if exists (
            select 1
            from public.profiles existing_p
            where existing_p.id <> old.id
              and lower(trim(coalesce(existing_p.role, ''))) = 'student'
              and trim(coalesce(existing_p.roll_no, '')) = v_roll_no
          ) then
            raise exception 'This Roll Number Is Already Registered';
          end if;

          new.first_name := v_first_name;
          new.surname := v_surname;
          new.division := v_division;
          new.roll_no := v_roll_no;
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
-- 4. SECURE ONE-TIME STUDENT PROFILE SAVE RPC (ATOMIC ROLL UNIQUENESS + LOCK)
-- ============================================================================
create or replace function public.save_student_profile_once(
  p_first_name text,
  p_surname text,
  p_division text,
  p_roll_no text,
  p_phone text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.profiles%rowtype;
  v_first_name text := trim(coalesce(p_first_name, ''));
  v_surname text := trim(coalesce(p_surname, ''));
  v_division text := upper(trim(coalesce(p_division, '')));
  v_roll_no text := trim(coalesce(p_roll_no, ''));
  v_phone text := trim(coalesce(p_phone, ''));
  v_saved_at timestamptz := now();
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select *
  into v_row
  from public.profiles
  where id = v_uid
  for update;

  if not found then
    raise exception 'Student profile not found';
  end if;

  if lower(trim(coalesce(v_row.role, ''))) <> 'student' then
    raise exception 'Only students can use this profile save form';
  end if;

  if coalesce(v_row.profile_locked, false) = true or coalesce(v_row.is_profile_saved, false) = true then
    raise exception 'Your Data Is Already Saved. You Cannot Change It Again.';
  end if;

  if v_first_name = '' or v_surname = '' or v_division = '' or v_roll_no = '' or v_phone = '' then
    raise exception 'Please Fill All Mandatory Fields';
  end if;

  if v_first_name !~ '^[A-Za-z]{2,}$' then
    raise exception 'Student Name must contain only alphabets and at least 2 characters';
  end if;

  if v_surname !~ '^[A-Za-z]{2,}$' then
    raise exception 'Student Surname must contain only alphabets and at least 2 characters';
  end if;

  if v_division not in ('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I') then
    raise exception 'Please select a valid Division (A to I)';
  end if;

  if v_roll_no !~ '^[0-9]+$' then
    raise exception 'Roll Number must contain only numbers';
  end if;

  if v_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'Please Enter Valid 10 Digit Phone Number';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('roll:' || v_roll_no));

  if exists (
    select 1
    from public.profiles existing_p
    where existing_p.id <> v_uid
      and lower(trim(coalesce(existing_p.role, ''))) = 'student'
      and trim(coalesce(existing_p.roll_no, '')) = v_roll_no
  ) then
    raise exception 'This Roll Number Is Already Registered';
  end if;

  update public.profiles
  set first_name = v_first_name,
      surname = v_surname,
      division = v_division,
      roll_no = v_roll_no,
      phone = v_phone,
      profile_completed = true,
      profile_locked = true,
      is_profile_saved = true,
      saved_date = v_saved_at,
      updated_at = v_saved_at
  where id = v_uid
  returning * into v_row;

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.save_student_profile_once(text, text, text, text, text) from public, anon;
grant execute on function public.save_student_profile_once(text, text, text, text, text) to authenticated, service_role;

-- ============================================================================
-- 5. SUPER ADMIN UNLOCK & FULL 5-FIELD UPDATE RPCS (NAYAN SANWALA ONLY)
-- ============================================================================
create or replace function public.unlock_student_profile(
  p_student_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null or not public.is_registered_super_admin() then
    raise exception 'Only the Super Admin can unlock student profiles';
  end if;

  update public.profiles
  set profile_locked = false,
      is_profile_saved = false,
      updated_at = now()
  where id = p_student_id
    and lower(trim(coalesce(role, ''))) = 'student';

  return found;
end;
$$;

revoke all on function public.unlock_student_profile(uuid) from public, anon;
grant execute on function public.unlock_student_profile(uuid) to authenticated, service_role;

drop function if exists public.super_admin_update_student_profile(uuid, text, text, text, text, text, boolean);
create or replace function public.super_admin_update_student_profile(
  p_student_id uuid,
  p_first_name text,
  p_surname text,
  p_division text,
  p_roll_no text,
  p_phone text,
  p_profile_locked boolean default true
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_first_name text := trim(coalesce(p_first_name, ''));
  v_surname text := trim(coalesce(p_surname, ''));
  v_division text := upper(trim(coalesce(p_division, '')));
  v_roll_no text := trim(coalesce(p_roll_no, ''));
  v_phone text := trim(coalesce(p_phone, ''));
  v_locked boolean := coalesce(p_profile_locked, true);
begin
  if auth.uid() is null or not public.is_registered_super_admin() then
    raise exception 'Only the Super Admin can update student profiles';
  end if;

  if v_roll_no <> '' then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('roll:' || v_roll_no));
    if exists (
      select 1
      from public.profiles existing_p
      where existing_p.id <> p_student_id
        and lower(trim(coalesce(existing_p.role, ''))) = 'student'
        and trim(coalesce(existing_p.roll_no, '')) = v_roll_no
    ) then
      raise exception 'This Roll Number Is Already Registered';
    end if;
  end if;

  update public.profiles
  set first_name = case when v_first_name <> '' then v_first_name else first_name end,
      surname = case when v_surname <> '' then v_surname else surname end,
      division = case when v_division <> '' then v_division else division end,
      roll_no = v_roll_no,
      phone = v_phone,
      profile_locked = v_locked,
      is_profile_saved = v_locked,
      saved_date = case when v_locked then coalesce(saved_date, now()) else saved_date end,
      updated_at = now()
  where id = p_student_id
    and lower(trim(coalesce(role, ''))) = 'student';

  return found;
end;
$$;

revoke all on function public.super_admin_update_student_profile(uuid, text, text, text, text, text, boolean) from public, anon;
grant execute on function public.super_admin_update_student_profile(uuid, text, text, text, text, text, boolean) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
