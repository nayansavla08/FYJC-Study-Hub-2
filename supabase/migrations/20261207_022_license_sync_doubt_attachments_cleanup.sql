-- Migration 022: Auto-Activate Approved Student Licenses, Doubt Desk Attachments & Dummy Announcements Cleanup
-- Safe, Additive & Idempotent (Does NOT alter or break any existing Supabase tables)

begin;

-- ============================================================================
-- 1. SAFE UNIQUE LICENSE KEY GENERATOR HELPER (NON-AMBIGUOUS CHARSET)
--    Allowed: ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789
--    Format : XXXX-XXXX-XXXX-XXXX with >=1 uppercase, >=1 lowercase, >=1 digit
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

    select exists(
      select 1 from public.student_licenses where license_key = v_candidate
    ) into v_exists;

    if not v_exists then
      return v_candidate;
    end if;

    if v_attempt >= 30 then
      raise exception 'Unable to generate unique student license key after 30 attempts.';
    end if;
  end loop;
end;
$$;

-- ============================================================================
-- 2. FIX PROFILE -> LICENSE TRIGGER TO AUTO-ACTIVATE APPROVED STUDENTS
-- ============================================================================
create or replace function public.sync_student_license_from_profile()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_role text := lower(trim(coalesce(new.role, '')));
  v_approval text := lower(trim(coalesce(new.approval_status, 'pending')));
  v_is_blocked boolean := coalesce(new.is_blocked, false);
  v_profile_saved boolean := (
    coalesce(new.profile_completed, false)
    or coalesce(new.is_profile_saved, false)
    or coalesce(new.profile_locked, false)
  );
  v_existing_key text := '';
  v_existing_valid_till text := '';
  v_final_key text := '';
begin
  if v_role in ('admin', 'super_admin') then
    return new;
  end if;

  if v_is_blocked then
    insert into public.student_licenses (student_id, license_status, license_key, valid_till)
    values (new.id, 'DEACTIVATED', '', '')
    on conflict (student_id) do update
      set license_status = 'DEACTIVATED',
          updated_at = now();
    return new;
  end if;

  if v_approval = 'rejected' then
    insert into public.student_licenses (student_id, license_status, license_key, valid_till)
    values (new.id, 'REJECTED', '', '')
    on conflict (student_id) do update
      set license_status = 'REJECTED',
          license_key = '',
          valid_till = '',
          updated_at = now();
    return new;
  end if;

  if v_approval = 'approved' then
    select license_key, valid_till
      into v_existing_key, v_existing_valid_till
    from public.student_licenses
    where student_id = new.id;

    if v_existing_key is not null
       and v_existing_key ~ '^[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}$' then
      v_final_key := v_existing_key;
    else
      v_final_key := public.generate_unique_student_license_key();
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
      'ACTIVATED',
      v_final_key,
      coalesce(nullif(trim(v_existing_valid_till), ''), '10 April 2027'),
      now(),
      now()
    )
    on conflict (student_id) do update
      set license_status = 'ACTIVATED',
          license_key = case
            when student_licenses.license_key ~ '^[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}$'
              then student_licenses.license_key
            else excluded.license_key
          end,
          valid_till = coalesce(nullif(trim(student_licenses.valid_till), ''), '10 April 2027'),
          approved_at = coalesce(student_licenses.approved_at, now()),
          updated_at = now();
    return new;
  end if;

  if v_profile_saved or v_approval = 'pending' then
    insert into public.student_licenses (student_id, license_status, license_key, valid_till)
    values (new.id, 'AWAITING', '', '')
    on conflict (student_id) do nothing;
  end if;

  -- Re-activate if previously deactivated when profile unblocked
  if tg_op = 'UPDATE' and coalesce(old.is_blocked, false) = true and not v_is_blocked then
    update public.student_licenses
    set license_status = case when license_key <> '' then 'ACTIVATED' else 'AWAITING' end,
        updated_at = now()
    where student_id = new.id
      and license_status = 'DEACTIVATED';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_profiles_sync_student_license on public.profiles;
create trigger trg_profiles_sync_student_license
  after insert or update of role, approval_status, is_blocked, profile_completed, is_profile_saved, profile_locked
  on public.profiles
  for each row
  execute function public.sync_student_license_from_profile();

-- ============================================================================
-- 3. ATOMIC RPC FOR APPROVED STUDENTS TO SELF-HEAL / ENSURE ACTIVATED LICENSE
-- ============================================================================
create or replace function public.ensure_my_approved_license(
  p_license_key text default '',
  p_valid_till text default '10 April 2027'
)
returns table (
  license_status text,
  license_key text,
  valid_till text
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile record;
  v_existing record;
  v_key text;
  v_valid text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select id, role, approval_status, is_blocked
    into v_profile
  from public.profiles
  where id = v_uid
  limit 1;

  if not found then
    return query select 'AWAITING'::text, ''::text, ''::text;
    return;
  end if;

  if coalesce(v_profile.is_blocked, false) then
    return query select 'DEACTIVATED'::text, ''::text, ''::text;
    return;
  end if;

  if lower(trim(coalesce(v_profile.approval_status, ''))) = 'rejected' then
    return query select 'REJECTED'::text, ''::text, ''::text;
    return;
  end if;

  if lower(trim(coalesce(v_profile.approval_status, ''))) <> 'approved' then
    return query select 'AWAITING'::text, ''::text, ''::text;
    return;
  end if;

  select sl.license_status, sl.license_key, sl.valid_till
    into v_existing
  from public.student_licenses sl
  where sl.student_id = v_uid
  limit 1;

  if found
     and v_existing.license_status = 'ACTIVATED'
     and coalesce(v_existing.license_key, '') ~ '^[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}$' then
    return query
      select
        v_existing.license_status,
        v_existing.license_key,
        coalesce(nullif(trim(v_existing.valid_till), ''), '10 April 2027');
    return;
  end if;

  if v_existing.license_key is not null
     and v_existing.license_key ~ '^[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}$' then
    v_key := v_existing.license_key;
  elsif p_license_key is not null
     and trim(p_license_key) ~ '^[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}$'
     and not exists(select 1 from public.student_licenses sl2 where sl2.license_key = trim(p_license_key) and sl2.student_id <> v_uid) then
    v_key := trim(p_license_key);
  else
    v_key := public.generate_unique_student_license_key();
  end if;

  v_valid := coalesce(
    nullif(trim(coalesce(v_existing.valid_till, '')), ''),
    nullif(trim(coalesce(p_valid_till, '')), ''),
    '10 April 2027'
  );

  insert into public.student_licenses (
    student_id,
    license_status,
    license_key,
    valid_till,
    approved_at,
    updated_at
  )
  values (v_uid, 'ACTIVATED', v_key, v_valid, now(), now())
  on conflict (student_id) do update
    set license_status = 'ACTIVATED',
        license_key = v_key,
        valid_till = v_valid,
        approved_at = coalesce(student_licenses.approved_at, now()),
        updated_at = now();

  return query select 'ACTIVATED'::text, v_key, v_valid;
end;
$$;

revoke all on function public.ensure_my_approved_license(text, text) from public, anon;
grant execute on function public.ensure_my_approved_license(text, text) to authenticated;

-- ============================================================================
-- 4. RETROACTIVE BACKFILL / REPAIR FOR ALL ALREADY-APPROVED STUDENTS
-- ============================================================================
do $$
declare
  rec record;
  v_key text;
begin
  for rec in
    select
      p.id,
      coalesce(p.is_blocked, false) as is_blocked,
      lower(trim(coalesce(p.approval_status, 'pending'))) as approval_status,
      sl.license_status as existing_status,
      sl.license_key as existing_key,
      sl.valid_till as existing_valid_till
    from public.profiles p
    left join public.student_licenses sl on sl.student_id = p.id
    where lower(trim(coalesce(p.role, ''))) not in ('admin', 'super_admin')
  loop
    if rec.is_blocked then
      insert into public.student_licenses (student_id, license_status, license_key, valid_till)
      values (rec.id, 'DEACTIVATED', coalesce(rec.existing_key, ''), coalesce(rec.existing_valid_till, ''))
      on conflict (student_id) do update
        set license_status = 'DEACTIVATED',
            updated_at = now();
    elsif rec.approval_status = 'rejected' then
      insert into public.student_licenses (student_id, license_status, license_key, valid_till)
      values (rec.id, 'REJECTED', '', '')
      on conflict (student_id) do update
        set license_status = 'REJECTED',
            license_key = '',
            valid_till = '',
            updated_at = now();
    elsif rec.approval_status = 'approved' then
      if rec.existing_key is not null
         and rec.existing_key ~ '^[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}$' then
        v_key := rec.existing_key;
      else
        v_key := public.generate_unique_student_license_key();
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
        rec.id,
        'ACTIVATED',
        v_key,
        coalesce(nullif(trim(coalesce(rec.existing_valid_till, '')), ''), '10 April 2027'),
        now(),
        now()
      )
      on conflict (student_id) do update
        set license_status = 'ACTIVATED',
            license_key = v_key,
            valid_till = coalesce(nullif(trim(coalesce(student_licenses.valid_till, '')), ''), '10 April 2027'),
            approved_at = coalesce(student_licenses.approved_at, now()),
            updated_at = now();
    else
      insert into public.student_licenses (student_id, license_status, license_key, valid_till)
      values (rec.id, 'AWAITING', '', '')
      on conflict (student_id) do nothing;
    end if;
  end loop;
end;
$$;

-- ============================================================================
-- 5. DOUBT DESK ATTACHMENTS (JPG, PNG, PDF FOR STUDENT & ADMIN)
-- ============================================================================
alter table public.student_queries
  add column if not exists student_attachment_path text,
  add column if not exists student_attachment_name text,
  add column if not exists student_attachment_type text,
  add column if not exists student_attachment_bucket text,
  add column if not exists admin_attachment_path text,
  add column if not exists admin_attachment_name text,
  add column if not exists admin_attachment_type text,
  add column if not exists admin_attachment_bucket text;

-- ============================================================================
-- 6. REMOVE ALL DUMMY / TESTING ANNOUNCEMENTS
-- ============================================================================
delete from public.announcements;

commit;

notify pgrst, 'reload schema';
