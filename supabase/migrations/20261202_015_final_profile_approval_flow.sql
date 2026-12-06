-- Migration 015: Final 5-Field Student Profile Completion & Realtime Approval Sync
-- Safe & Idempotent. Reversible via 20261202_015_final_profile_approval_flow.rollback.sql

begin;

-- ============================================================================
-- 1. ENSURE REALTIME PUBLICATION INCLUDES public.profiles FOR INSTANT APPROVAL SYNC
-- ============================================================================
do $$
begin
  if exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  ) and not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;
exception
  when insufficient_privilege or undefined_object then
    null;
end $$;

-- ============================================================================
-- 2. UPDATE PROFILE SENSITIVE FIELDS TRIGGER (5 MANDATORY FIELDS; BATCH OPTIONAL)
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
  v_batch text;
  v_roll_no text;
  v_roll_digits text;
  v_seat_no text;
  v_phone text;
  v_student_saving boolean := false;
begin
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
      new.profile_completed := false;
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

    if not v_is_super_admin then
      if (new.profile_locked is distinct from old.profile_locked and coalesce(new.profile_locked, false) = false)
         or (new.is_profile_saved is distinct from old.is_profile_saved and coalesce(new.is_profile_saved, false) = false) then
        raise exception 'Only the Super Admin can unlock a student profile';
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

          if v_first_name !~ '^[A-Za-z][A-Za-z ]{1,}$' then
            raise exception 'Student Name must contain only alphabets and at least 2 characters';
          end if;

          if v_surname !~ '^[A-Za-z][A-Za-z ]{1,}$' then
            raise exception 'Student Surname must contain only alphabets and at least 2 characters';
          end if;

          if v_division not in ('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I') then
            raise exception 'Please select a valid Division (A to I)';
          end if;

          if v_batch <> '' and v_batch not in ('B1', 'B2') then
            raise exception 'Please select a valid Batch (B1 or B2)';
          end if;

          if v_roll_no !~ '^([0-9]+|FYJC_[0-9]+)$' then
            raise exception 'Roll Number must be numbers or format FYJC_001';
          end if;

          if v_phone !~ '^[6-9][0-9]{9}$' then
            raise exception 'Please Enter Valid 10 Digit Phone Number';
          end if;

          v_roll_digits := regexp_replace(v_roll_no, '\D', '', 'g');
          v_seat_no := case
            when nullif(trim(coalesce(new.seat_no, '')), '') is not null then upper(trim(new.seat_no))
            when v_roll_digits <> '' then 'FYJC_' || lpad(right(v_roll_digits, 3), 3, '0')
            else v_roll_no
          end;

          perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('roll:' || v_roll_no));

          if exists (
            select 1
            from public.profiles existing_p
            where existing_p.id <> old.id
              and lower(trim(coalesce(existing_p.role, ''))) = 'student'
              and upper(trim(coalesce(existing_p.roll_no, ''))) = v_roll_no
          ) then
            raise exception 'This Roll Number Is Already Registered';
          end if;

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
-- 3. UPDATE save_student_profile_once RPC (ALLOW EMPTY p_batch FOR 5-FIELD FORM)
-- ============================================================================
create or replace function public.save_student_profile_once(
  p_first_name text,
  p_surname text,
  p_division text,
  p_batch text default '',
  p_roll_no text default '',
  p_phone text default '',
  p_seat_no text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.profiles%rowtype;
  v_first_name text := regexp_replace(trim(coalesce(p_first_name, '')), '\s+', ' ', 'g');
  v_surname text := regexp_replace(trim(coalesce(p_surname, '')), '\s+', ' ', 'g');
  v_division text := upper(trim(coalesce(p_division, '')));
  v_batch text := upper(trim(coalesce(p_batch, '')));
  v_roll_no text := upper(trim(coalesce(p_roll_no, '')));
  v_roll_digits text;
  v_seat_no text;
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

  if v_first_name !~ '^[A-Za-z][A-Za-z ]{1,}$' then
    raise exception 'Student Name must contain only alphabets and at least 2 characters';
  end if;

  if v_surname !~ '^[A-Za-z][A-Za-z ]{1,}$' then
    raise exception 'Student Surname must contain only alphabets and at least 2 characters';
  end if;

  if v_division not in ('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I') then
    raise exception 'Please select a valid Division (A to I)';
  end if;

  if v_batch <> '' and v_batch not in ('B1', 'B2') then
    raise exception 'Please select a valid Batch (B1 or B2)';
  end if;

  if v_roll_no !~ '^([0-9]+|FYJC_[0-9]+)$' then
    raise exception 'Roll Number must be numbers or format FYJC_001';
  end if;

  if v_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'Please Enter Valid 10 Digit Phone Number';
  end if;

  v_roll_digits := regexp_replace(v_roll_no, '\D', '', 'g');
  v_seat_no := case
    when nullif(trim(coalesce(p_seat_no, '')), '') is not null then upper(trim(p_seat_no))
    when v_roll_digits <> '' then 'FYJC_' || lpad(right(v_roll_digits, 3), 3, '0')
    else v_roll_no
  end;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('roll:' || v_roll_no));

  if exists (
    select 1
    from public.profiles existing_p
    where existing_p.id <> v_uid
      and lower(trim(coalesce(existing_p.role, ''))) = 'student'
      and upper(trim(coalesce(existing_p.roll_no, ''))) = v_roll_no
  ) then
    raise exception 'This Roll Number Is Already Registered';
  end if;

  update public.profiles
  set first_name = v_first_name,
      surname = v_surname,
      division = v_division,
      batch = v_batch,
      roll_no = v_roll_no,
      seat_no = v_seat_no,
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

revoke all on function public.save_student_profile_once(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.save_student_profile_once(text, text, text, text, text, text, text) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
