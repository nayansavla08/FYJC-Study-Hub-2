-- Migration 032: Unify License Status Single Source of Truth & Fix Deactivated -> Activated Re-Activation Sync
-- Safe, Additive & Idempotent

begin;

-- ============================================================================
-- 1. BACKFILL & RECONCILE ANY CONFLICTING PROFILE / LICENSE / BLOCKED FLAGS
-- ============================================================================
-- Enforce Single Source of Truth rules:
--   * activated   => is_blocked = false, blocked_at = null, blocked_by = null, approval_status = 'approved'
--   * awaiting    => is_blocked = false, blocked_at = null, blocked_by = null, approval_status = 'pending', license_validity = null
--   * deactivated => is_blocked = true, license_validity = null
update public.profiles
set
  license_status = case
    when lower(trim(coalesce(license_status, ''))) = 'activated'
      and coalesce(is_blocked, false) = false
      and lower(trim(coalesce(approval_status, ''))) <> 'rejected'
      then 'activated'
    when lower(trim(coalesce(license_status, ''))) = 'awaiting'
      and coalesce(is_blocked, false) = false
      then 'awaiting'
    when coalesce(is_blocked, false) = true
      or lower(trim(coalesce(license_status, ''))) = 'deactivated'
      or lower(trim(coalesce(approval_status, ''))) = 'rejected'
      then 'deactivated'
    when lower(trim(coalesce(approval_status, ''))) = 'approved'
      then 'activated'
    else 'awaiting'
  end,
  is_blocked = case
    when lower(trim(coalesce(license_status, ''))) = 'deactivated'
      or coalesce(is_blocked, false) = true
      then true
    else false
  end,
  blocked_at = case
    when lower(trim(coalesce(license_status, ''))) in ('activated', 'awaiting')
      and coalesce(is_blocked, false) = false
      then null
    else blocked_at
  end,
  blocked_by = case
    when lower(trim(coalesce(license_status, ''))) in ('activated', 'awaiting')
      and coalesce(is_blocked, false) = false
      then null
    else blocked_by
  end,
  updated_at = now()
where lower(trim(coalesce(role, ''))) = 'student';

-- ============================================================================
-- 2. HARDEN SYNC TRIGGER: public.profiles -> public.student_licenses
--    Explicit profiles.license_status ALWAYS takes precedence over stale flags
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

  -- Explicit profiles.license_status + is_blocked is the single source of truth
  if v_is_blocked or v_lic_status = 'deactivated' then
    v_mapped_status := 'DEACTIVATED';
  elsif v_lic_status = 'awaiting' then
    v_mapped_status := 'AWAITING';
  elsif v_lic_status = 'activated' then
    v_mapped_status := 'ACTIVATED';
  elsif v_approval = 'rejected' then
    v_mapped_status := 'REJECTED';
  elsif v_approval = 'approved' then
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
-- 3. ATOMIC ADMIN RPCS: NO CONFLICTING STATE ON RE-ACTIVATION OR AWAITING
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
      is_blocked = (p_status = 'rejected'),
      blocked_at = case when p_status = 'rejected' then coalesce(blocked_at, now()) else null end,
      blocked_by = case when p_status = 'rejected' then coalesce(blocked_by, v_admin_uid) else null end,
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
  v_next_approval text;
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

  if coalesce(p_blocked, false) then
    v_next_license := 'deactivated';
    v_next_approval := coalesce(nullif(trim(v_approval), ''), 'pending');
  elsif lower(trim(coalesce(v_approval, ''))) = 'pending' then
    v_next_license := 'awaiting';
    v_next_approval := 'pending';
  else
    v_next_license := 'activated';
    v_next_approval := 'approved';
  end if;

  update public.profiles
  set is_blocked = coalesce(p_blocked, false),
      blocked_at = case when coalesce(p_blocked, false) then now() else null end,
      blocked_by = case when coalesce(p_blocked, false) then v_admin_uid else null end,
      license_status = v_next_license,
      approval_status = v_next_approval,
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

-- Backfill student_licenses strictly matching reconciled public.profiles rows
insert into public.student_licenses (
  student_id,
  license_status,
  license_key,
  valid_till,
  approved_at,
  updated_at
)
select
  p.id,
  case
    when coalesce(p.is_blocked, false) or lower(trim(coalesce(p.license_status, ''))) = 'deactivated' then 'DEACTIVATED'
    when lower(trim(coalesce(p.license_status, ''))) = 'awaiting' then 'AWAITING'
    when lower(trim(coalesce(p.license_status, ''))) = 'activated' then 'ACTIVATED'
    else 'AWAITING'
  end,
  coalesce(nullif(trim(coalesce(p.license_key, '')), ''), ''),
  case
    when coalesce(p.is_blocked, false) = false and lower(trim(coalesce(p.license_status, ''))) = 'activated'
      then coalesce(to_char(p.license_validity, 'DD FMMonth YYYY'), '10 April 2027')
    else ''
  end,
  case
    when coalesce(p.is_blocked, false) = false and lower(trim(coalesce(p.license_status, ''))) = 'activated' then now()
    else null
  end,
  now()
from public.profiles p
where lower(trim(coalesce(p.role, ''))) = 'student'
on conflict (student_id) do update
  set license_status = excluded.license_status,
      valid_till = case
        when excluded.license_status = 'ACTIVATED'
          then coalesce(nullif(trim(student_licenses.valid_till), ''), excluded.valid_till)
        else ''
      end,
      updated_at = now();

commit;

notify pgrst, 'reload schema';
