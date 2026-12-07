-- Migration 023: Complete Admin-Controlled Student License Status System on public.profiles
-- Safe, Additive & Idempotent (Does NOT delete any existing license data or break existing tables)

begin;

-- ============================================================================
-- 1. ADD LICENSE COLUMNS TO public.profiles (SAFE MIGRATION)
-- ============================================================================
alter table public.profiles
  add column if not exists license_status text,
  add column if not exists license_key text,
  add column if not exists license_validity date;

alter table public.profiles
  alter column license_status set default 'awaiting';

-- Normalize any null/empty values safely before adding constraints
update public.profiles
set license_key = null
where license_key is not null and trim(license_key) = '';

-- Ensure license_status only allows 'awaiting', 'activated', 'deactivated'
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_license_status_chk'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_license_status_chk
      check (license_status in ('awaiting', 'activated', 'deactivated'))
      not valid;
  end if;
end;
$$;

-- ============================================================================
-- 2. UPDATE UNIQUE LICENSE KEY GENERATOR TO CHECK BOTH profiles & student_licenses
-- ============================================================================
create or replace function public.generate_unique_student_license_key()
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  v_upper text := 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_lower text := 'abcdefghijkmnpqrstuvwxyz';
  v_digit text := '23456789';
  v_raw text[];
  v_candidate text;
  v_pos int;
  v_j int;
  v_tmp text;
  v_attempt int := 0;
  v_exists boolean;
begin
  loop
    v_attempt := v_attempt + 1;
    v_raw := array[]::text[];

    -- Seed guaranteed uppercase, lowercase, and digit
    v_raw := array_append(v_raw, substr(v_upper, floor(random() * length(v_upper) + 1)::int, 1));
    v_raw := array_append(v_raw, substr(v_lower, floor(random() * length(v_lower) + 1)::int, 1));
    v_raw := array_append(v_raw, substr(v_digit, floor(random() * length(v_digit) + 1)::int, 1));

    for v_pos in 4..16 loop
      v_raw := array_append(v_raw, substr(v_chars, floor(random() * length(v_chars) + 1)::int, 1));
    end loop;

    -- Fisher-Yates shuffle across 16 positions
    for v_pos in reverse 16..2 loop
      v_j := floor(random() * v_pos + 1)::int;
      v_tmp := v_raw[v_pos];
      v_raw[v_pos] := v_raw[v_j];
      v_raw[v_j] := v_tmp;
    end loop;

    v_candidate :=
      v_raw[1] || v_raw[2] || v_raw[3] || v_raw[4] || '-' ||
      v_raw[5] || v_raw[6] || v_raw[7] || v_raw[8] || '-' ||
      v_raw[9] || v_raw[10] || v_raw[11] || v_raw[12] || '-' ||
      v_raw[13] || v_raw[14] || v_raw[15] || v_raw[16];

    select (
      exists(select 1 from public.profiles where license_key = v_candidate)
      or exists(select 1 from public.student_licenses where license_key = v_candidate)
    ) into v_exists;

    if not v_exists then
      return v_candidate;
    end if;

    if v_attempt >= 50 then
      raise exception 'Unable to generate unique student license key after 50 attempts.';
    end if;
  end loop;
end;
$$;

-- ============================================================================
-- 3. SAFE BACKFILL FOR ALL EXISTING PROFILES & PRESERVATION OF EXISTING LICENSES
-- ============================================================================
do $$
declare
  rec record;
  v_status text;
  v_key text;
  v_validity date;
  v_valid_till_text text;
begin
  for rec in
    select
      p.id,
      lower(trim(coalesce(p.role, 'student'))) as role,
      lower(trim(coalesce(p.approval_status, 'pending'))) as approval_status,
      coalesce(p.is_blocked, false) as is_blocked,
      lower(trim(coalesce(p.license_status, ''))) as p_lic_status,
      nullif(trim(coalesce(p.license_key, '')), '') as p_lic_key,
      p.license_validity as p_lic_validity,
      upper(trim(coalesce(sl.license_status, ''))) as sl_status,
      nullif(trim(coalesce(sl.license_key, '')), '') as sl_key,
      nullif(trim(coalesce(sl.valid_till, '')), '') as sl_valid_till
    from public.profiles p
    left join public.student_licenses sl on sl.student_id = p.id
  loop
    if rec.role in ('admin', 'super_admin') then
      update public.profiles
      set license_status = coalesce(nullif(rec.p_lic_status, ''), 'activated')
      where id = rec.id;
      continue;
    end if;

    -- Determine effective license_status safely without losing existing activated/deactivated data
    if rec.is_blocked or rec.sl_status = 'DEACTIVATED' or rec.p_lic_status = 'deactivated' then
      v_status := 'deactivated';
    elsif rec.sl_status = 'REJECTED' or rec.approval_status = 'rejected' then
      v_status := 'deactivated';
    elsif rec.sl_status = 'ACTIVATED' or rec.p_lic_status = 'activated' or rec.approval_status = 'approved' then
      v_status := 'activated';
    else
      v_status := 'awaiting';
    end if;

    -- Preserve existing unique key if valid & unused by another profile; otherwise generate unique key
    v_key := null;
    if rec.p_lic_key is not null
       and not exists(select 1 from public.profiles p2 where p2.license_key = rec.p_lic_key and p2.id <> rec.id) then
      v_key := rec.p_lic_key;
    elsif rec.sl_key is not null
          and not exists(select 1 from public.profiles p2 where p2.license_key = rec.sl_key and p2.id <> rec.id) then
      v_key := rec.sl_key;
    else
      v_key := public.generate_unique_student_license_key();
    end if;

    if v_status = 'activated' then
      v_validity := coalesce(rec.p_lic_validity, date '2027-04-10');
      v_valid_till_text := coalesce(rec.sl_valid_till, '10 April 2027');
    else
      v_validity := null;
      v_valid_till_text := '';
    end if;

    update public.profiles
    set license_status = v_status,
        license_key = v_key,
        license_validity = v_validity,
        approval_status = case
          when v_status = 'activated' then 'approved'
          when v_status = 'awaiting' and rec.approval_status = 'approved' then 'pending'
          else approval_status
        end
    where id = rec.id;

    insert into public.student_licenses (
      student_id,
      license_status,
      license_key,
      valid_till,
      approved_at,
      updated_at
    )
    values (
      rec.id,
      case
        when rec.approval_status = 'rejected' then 'REJECTED'
        when v_status = 'activated' then 'ACTIVATED'
        when v_status = 'deactivated' then 'DEACTIVATED'
        else 'AWAITING'
      end,
      case
        when rec.approval_status = 'rejected' then ''
        when v_key ~ '^[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}$' then v_key
        else ''
      end,
      v_valid_till_text,
      case when v_status = 'activated' then now() else null end,
      now()
    )
    on conflict (student_id) do update
      set license_status = excluded.license_status,
          license_key = case
            when excluded.license_status = 'REJECTED' then ''
            when student_licenses.license_key ~ '^[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}$'
              then student_licenses.license_key
            else excluded.license_key
          end,
          valid_till = case
            when excluded.license_status = 'ACTIVATED'
              then coalesce(nullif(trim(student_licenses.valid_till), ''), '10 April 2027')
            else ''
          end,
          approved_at = case
            when excluded.license_status = 'ACTIVATED'
              then coalesce(student_licenses.approved_at, now())
            else student_licenses.approved_at
          end,
          updated_at = now();
  end loop;
end;
$$;

-- Now enforce NOT NULL on license_status and UNIQUE on license_key
update public.profiles
set license_status = 'awaiting'
where license_status is null;

alter table public.profiles
  alter column license_status set not null,
  alter column license_status set default 'awaiting';

alter table public.profiles
  validate constraint profiles_license_status_chk;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_license_key_unique'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_license_key_unique unique (license_key);
  end if;
end;
$$;

create index if not exists profiles_license_status_idx
  on public.profiles (license_status);

-- ============================================================================
-- 4. ENFORCE LICENSE STATUS IN is_approved_student() (RLS & STORAGE PROTECTION)
-- ============================================================================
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
        and coalesce(p.is_blocked, false) = false
        and lower(trim(coalesce(p.license_status, 'awaiting'))) = 'activated'
    );
$$;

revoke all on function public.is_approved_student() from public, anon;
grant execute on function public.is_approved_student() to authenticated;

-- ============================================================================
-- 5. HARDEN protect_profile_sensitive_fields() FOR LICENSE SECURITY & KEY GEN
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
  -- System / auth trigger inserts (v_uid is null when auth.users trigger fires)
  if v_uid is null then
    if v_jwt_role in ('anon', 'authenticated') then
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

    -- Strictly block students from altering license_status, license_key, or license_validity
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
-- 6. SYNC TRIGGER: public.profiles <-> public.student_licenses
-- ============================================================================
create or replace function public.sync_student_license_from_profile()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_role text := lower(trim(coalesce(new.role, '')));
  v_lic_status text := lower(trim(coalesce(new.license_status, 'awaiting')));
  v_approval text := lower(trim(coalesce(new.approval_status, 'pending')));
  v_is_blocked boolean := coalesce(new.is_blocked, false);
  v_key text := trim(coalesce(new.license_key, ''));
  v_valid_till text;
  v_mapped_status text;
begin
  if v_role in ('admin', 'super_admin') then
    return new;
  end if;

  if v_key = '' then
    v_key := public.generate_unique_student_license_key();
    update public.profiles set license_key = v_key where id = new.id;
  end if;

  if v_is_blocked or v_lic_status = 'deactivated' then
    v_mapped_status := 'DEACTIVATED';
  elsif v_approval = 'rejected' then
    v_mapped_status := 'REJECTED';
  elsif v_lic_status = 'activated' or v_approval = 'approved' then
    v_mapped_status := 'ACTIVATED';
  else
    v_mapped_status := 'AWAITING';
  end if;

  if v_mapped_status = 'ACTIVATED' then
    v_valid_till := case
      when new.license_validity is not null then to_char(new.license_validity, 'DD FMMonth YYYY')
      else '10 April 2027'
    end;
  else
    v_valid_till := '';
  end if;

  insert into public.student_licenses (
    student_id,
    license_status,
    license_key,
    valid_till,
    approved_at,
    updated_at
  )
  values (
    new.id,
    v_mapped_status,
    case when v_mapped_status = 'REJECTED' then '' else v_key end,
    v_valid_till,
    case when v_mapped_status = 'ACTIVATED' then now() else null end,
    now()
  )
  on conflict (student_id) do update
    set license_status = excluded.license_status,
        license_key = case
          when excluded.license_status = 'REJECTED' then ''
          when student_licenses.license_key ~ '^[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}$'
            then student_licenses.license_key
          else excluded.license_key
        end,
        valid_till = case
          when excluded.license_status = 'ACTIVATED'
            then coalesce(nullif(trim(student_licenses.valid_till), ''), excluded.valid_till)
          else ''
        end,
        approved_at = case
          when excluded.license_status = 'ACTIVATED'
            then coalesce(student_licenses.approved_at, now())
          else student_licenses.approved_at
        end,
        updated_at = now();

  return new;
end;
$$;

drop trigger if exists trg_profiles_sync_student_license on public.profiles;
create trigger trg_profiles_sync_student_license
  after insert or update of role, approval_status, is_blocked, license_status, license_key, license_validity, profile_completed, is_profile_saved, profile_locked
  on public.profiles
  for each row
  execute function public.sync_student_license_from_profile();

-- ============================================================================
-- 7. ADMIN-ONLY ATOMIC RPC TO CHANGE LICENSE STATUS (AWAITING/ACTIVATED/DEACTIVATED)
-- ============================================================================
create or replace function public.admin_set_student_license_status(
  p_student_id uuid,
  p_license_status text,
  p_valid_till text default '10 April 2027'
)
returns table (
  student_id uuid,
  license_status text,
  license_key text,
  license_validity date,
  valid_till text
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_admin_uid uuid := auth.uid();
  v_admin_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_next text := lower(trim(coalesce(p_license_status, '')));
  v_prof record;
  v_key text;
  v_validity date;
  v_valid_till text;
  v_name text;
begin
  if v_admin_uid is null or not public.is_admin() then
    raise exception 'Only Admin can update student license status';
  end if;

  if v_next not in ('awaiting', 'activated', 'deactivated') then
    raise exception 'Invalid license status. Allowed values: awaiting, activated, deactivated';
  end if;

  select p.id, p.role, p.email, p.first_name, p.surname, p.license_key, p.license_validity
    into v_prof
  from public.profiles p
  where p.id = p_student_id
  for update;

  if not found then
    raise exception 'Student profile not found';
  end if;

  if lower(trim(coalesce(v_prof.role, ''))) <> 'student' then
    raise exception 'License status applies only to student accounts';
  end if;

  v_key := nullif(trim(coalesce(v_prof.license_key, '')), '');
  if v_key is null then
    v_key := public.generate_unique_student_license_key();
  end if;

  if v_next = 'activated' then
    v_validity := coalesce(v_prof.license_validity, date '2027-04-10');
    v_valid_till := coalesce(nullif(trim(coalesce(p_valid_till, '')), ''), '10 April 2027');
  else
    v_validity := null;
    v_valid_till := '';
  end if;

  update public.profiles
  set license_status = v_next,
      license_key = v_key,
      license_validity = v_validity,
      approval_status = case
        when v_next = 'activated' then 'approved'
        when v_next = 'awaiting' then 'pending'
        else approval_status
      end,
      is_blocked = (v_next = 'deactivated'),
      blocked_at = case when v_next = 'deactivated' then now() else null end,
      blocked_by = case when v_next = 'deactivated' then v_admin_uid else null end,
      updated_at = now()
  where id = p_student_id;

  v_name := coalesce(
    nullif(trim(coalesce(v_prof.first_name, '') || ' ' || coalesce(v_prof.surname, '')), ''),
    v_prof.email,
    'Student'
  );

  insert into public.license_audit_logs (
    admin_id, admin_email, action, target_student_id, target_student_name, target_student_email, details
  ) values (
    v_admin_uid,
    v_admin_email,
    case when v_next = 'activated' then 'ACTIVATE' when v_next = 'deactivated' then 'DEACTIVATE' else 'UPDATE_VALID_TILL' end,
    p_student_id,
    v_name,
    coalesce(v_prof.email, ''),
    format('Admin changed license status to %s', v_next)
  );

  return query
  select
    p_student_id,
    v_next,
    case when v_next = 'activated' then v_key else ''::text end,
    v_validity,
    v_valid_till;
end;
$$;

revoke all on function public.admin_set_student_license_status(uuid, text, text) from public, anon;
grant execute on function public.admin_set_student_license_status(uuid, text, text) to authenticated, service_role;

-- Update existing set_student_approval & admin_set_student_block RPCs to keep profiles.license_status aligned
create or replace function public.set_student_approval(
  p_student_id uuid,
  p_status text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_admin_uid uuid := auth.uid();
  v_admin_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_role text;
  v_email text;
  v_name text;
  v_previous_status text;
  v_existing_key text;
begin
  if v_admin_uid is null or not public.is_admin() then
    raise exception 'Only an Admin can approve or reject students';
  end if;

  if p_status is null or p_status not in ('pending', 'approved', 'rejected') then
    raise exception 'Invalid approval status';
  end if;

  select role, email, trim(coalesce(first_name, '') || ' ' || coalesce(surname, '')), approval_status, license_key
  into v_role, v_email, v_name, v_previous_status, v_existing_key
  from public.profiles
  where id = p_student_id
  for update;

  if not found then
    raise exception 'Student profile not found';
  end if;

  if lower(trim(coalesce(v_role, ''))) <> 'student' then
    raise exception 'Only student accounts can be approved or rejected';
  end if;

  if nullif(trim(coalesce(v_existing_key, '')), '') is null then
    v_existing_key := public.generate_unique_student_license_key();
  end if;

  update public.profiles
  set approval_status = p_status,
      license_status = case
        when p_status = 'approved' then 'activated'
        when p_status = 'rejected' then 'deactivated'
        else 'awaiting'
      end,
      license_key = v_existing_key,
      license_validity = case
        when p_status = 'approved' then coalesce(license_validity, date '2027-04-10')
        else null
      end,
      is_blocked = case when p_status = 'approved' then false else is_blocked end,
      updated_at = now()
  where id = p_student_id;

  if p_status in ('approved', 'rejected') and v_previous_status is distinct from p_status then
    insert into public.admin_audit_logs (
      admin_id, admin_email, action, target_student_id, target_student_email, target_student_name, details
    ) values (
      v_admin_uid,
      v_admin_email,
      case when p_status = 'approved' then 'approve' else 'reject' end,
      p_student_id,
      coalesce(v_email, ''),
      coalesce(nullif(v_name, ''), coalesce(v_email, 'Student')),
      format('Changed approval status from %s to %s', coalesce(v_previous_status, 'pending'), p_status)
    );
  end if;

  return true;
end;
$$;

revoke all on function public.set_student_approval(uuid, text) from public, anon;
grant execute on function public.set_student_approval(uuid, text) to authenticated, service_role;

create or replace function public.admin_set_student_block(
  p_student_id uuid,
  p_blocked boolean
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_admin_uid uuid := auth.uid();
  v_admin_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_role text;
  v_email text;
  v_name text;
  v_approval text;
  v_next_license text;
begin
  if v_admin_uid is null or not public.is_admin() then
    raise exception 'Only an Admin can block or unblock students';
  end if;

  select role, email, trim(coalesce(first_name, '') || ' ' || coalesce(surname, '')), approval_status
  into v_role, v_email, v_name, v_approval
  from public.profiles
  where id = p_student_id
  for update;

  if not found then
    raise exception 'Student profile not found';
  end if;

  if lower(trim(coalesce(v_role, ''))) <> 'student' then
    raise exception 'Only student accounts can be blocked or unblocked';
  end if;

  v_next_license := case
    when coalesce(p_blocked, false) then 'deactivated'
    when lower(trim(coalesce(v_approval, ''))) = 'approved' then 'activated'
    else 'awaiting'
  end;

  update public.profiles
  set is_blocked = coalesce(p_blocked, false),
      blocked_at = case when coalesce(p_blocked, false) then now() else null end,
      blocked_by = case when coalesce(p_blocked, false) then v_admin_uid else null end,
      license_status = v_next_license,
      license_validity = case
        when v_next_license = 'activated' then coalesce(license_validity, date '2027-04-10')
        else null
      end,
      updated_at = now()
  where id = p_student_id;

  insert into public.admin_audit_logs (
    admin_id, admin_email, action, target_student_id, target_student_email, target_student_name, details
  ) values (
    v_admin_uid,
    v_admin_email,
    case when coalesce(p_blocked, false) then 'block' else 'unblock' end,
    p_student_id,
    coalesce(v_email, ''),
    coalesce(nullif(v_name, ''), coalesce(v_email, 'Student')),
    case when coalesce(p_blocked, false) then 'Student account blocked by Admin' else 'Student account unblocked by Admin' end
  );

  return true;
end;
$$;

revoke all on function public.admin_set_student_block(uuid, boolean) from public, anon;
grant execute on function public.admin_set_student_block(uuid, boolean) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
