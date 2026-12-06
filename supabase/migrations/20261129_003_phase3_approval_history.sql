-- Phase 3 Migration: Approval History Protection & Single-Writer Audit Trigger
-- Reversible via 20261129_003_phase3_approval_history.rollback.sql
--
-- Preserves existing live functions without alteration:
--   public.handle_new_user(), public.is_admin(), public.is_registered_super_admin(),
--   public.protect_profile_role(), public.validate_student_profile()
-- Preserves existing table, constraints, RLS policy, and all historical rows:
--   public.student_approval_audit
--
-- Reserved maintenance actor convention:
--   When auth.uid() IS NULL during trusted database-level maintenance
--   (SQL Editor / postgres / service_role direct UPDATE on public.profiles),
--   student_approval_audit.changed_by records '00000000-0000-0000-0000-000000000000'::uuid.
--   This nil UUID is strictly a reserved database/system-maintenance marker and
--   NOT a real Super Admin account.

begin;

-- ============================================================================
-- 1. REINFORCE LEAST-PRIVILEGE GRANTS & RLS ON public.student_approval_audit
-- ============================================================================
alter table public.student_approval_audit enable row level security;

revoke all on table public.student_approval_audit from public;
revoke all on table public.student_approval_audit from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.student_approval_audit from authenticated;
grant select on table public.student_approval_audit to authenticated;

-- ============================================================================
-- 2. CLOSE DIRECT approval_status UPDATE BYPASS & HARDEN NULL auth.uid() GUARD
-- Trigger order on public.profiles UPDATE remains deterministic:
--   1. protect_profile_role            (BEFORE UPDATE OF role, existing)
--   2. protect_profile_sensitive_fields (BEFORE INSERT OR UPDATE, updated here)
--   3. validate_student_profile        (BEFORE INSERT OR UPDATE, existing)
--   4. audit_student_approval_change   (AFTER UPDATE OF approval_status, added below)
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
begin
  -- Allow trusted internal triggers (e.g. handle_new_user) and SQL Editor / service_role
  -- maintenance, while rejecting any unauthenticated ('anon') or sub-less 'authenticated'
  -- API request context even if RLS/grants were ever misconfigured in the future.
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
    end if;

    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- Immutable identifiers / audit timestamps for all client updates
    if new.id is distinct from old.id then
      raise exception 'Profile id cannot be modified';
    end if;

    if new.created_at is distinct from old.created_at then
      raise exception 'Profile created_at cannot be modified';
    end if;

    -- Email cannot be altered via client API except by registered Super Admin
    if new.email is distinct from old.email and not v_is_super_admin then
      raise exception 'Profile email cannot be modified';
    end if;

    -- Only the registered Super Admin may alter approval_status via API/RPC
    if new.approval_status is distinct from old.approval_status then
      if not v_is_super_admin then
        if not v_is_admin then
          raise exception 'Students cannot modify approval_status';
        end if;
        raise exception 'Only the registered Super Admin can modify approval_status';
      end if;
    end if;

    -- Prevent ordinary admins from altering another admin or super_admin profile
    if v_is_admin and not v_is_super_admin and old.id is distinct from v_uid then
      if lower(trim(coalesce(old.role, ''))) <> 'student' then
        raise exception 'Only the Super Admin can modify administrator accounts';
      end if;
    end if;

    return new;
  end if;

  return new;
end;
$$;

revoke all on function public.protect_profile_sensitive_fields() from public;
revoke all on function public.protect_profile_sensitive_fields() from anon;

-- ============================================================================
-- 3. AUTHORITATIVE SINGLE-WRITER AUDIT TRIGGER FOR approval_status CHANGES
-- Fires AFTER UPDATE OF approval_status ONLY when OLD.approval_status IS
-- DISTINCT FROM NEW.approval_status. Guaranteed to execute at most once per
-- committed status transition regardless of update path (set_student_approval
-- RPC, direct Super Admin REST/SQL UPDATE, or trusted maintenance UPDATE).
-- ============================================================================
create or replace function public.audit_student_approval_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  -- Reserved nil UUID strictly denotes database/system-maintenance actor
  -- when auth.uid() IS NULL (never represents a real Super Admin account).
  c_system_maintenance_actor constant uuid := '00000000-0000-0000-0000-000000000000'::uuid;
begin
  if old.approval_status is distinct from new.approval_status then
    insert into public.student_approval_audit (
      student_id,
      student_email,
      previous_status,
      new_status,
      changed_by,
      changed_at
    )
    values (
      new.id,
      new.email,
      old.approval_status,
      new.approval_status,
      coalesce(auth.uid(), c_system_maintenance_actor),
      now()
    );
  end if;

  return new;
end;
$$;

revoke all on function public.audit_student_approval_change() from public;
revoke all on function public.audit_student_approval_change() from anon;

drop trigger if exists audit_student_approval_change on public.profiles;
create trigger audit_student_approval_change
  after update of approval_status on public.profiles
  for each row
  when (old.approval_status is distinct from new.approval_status)
  execute function public.audit_student_approval_change();

-- ============================================================================
-- 4. REMOVE DUPLICATE AUDIT INSERT FROM public.set_student_approval()
-- Preserves exact Super Admin auth check, status validation, row lock,
-- student-only check, and profile_completed check. Audit logging is delegated
-- exclusively to the AFTER UPDATE trigger audit_student_approval_change.
-- ============================================================================
create or replace function public.set_student_approval(
  p_student_id uuid,
  p_status text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_role text;
  v_previous_status text;
  v_profile_completed boolean;
begin
  -- Require an authenticated, registered Super Admin.
  if auth.uid() is null
     or not public.is_registered_super_admin() then
    raise exception
      'Only the registered Super Admin can approve or reject students';
  end if;

  -- Validate the requested status.
  if p_status is null
     or p_status not in ('pending', 'approved', 'rejected') then
    raise exception 'Invalid approval status';
  end if;

  -- Lock the student's profile while processing.
  select
    role,
    approval_status,
    profile_completed
  into
    v_role,
    v_previous_status,
    v_profile_completed
  from public.profiles
  where id = p_student_id
  for update;

  if not found then
    raise exception 'Student profile not found';
  end if;

  if v_role <> 'student' then
    raise exception 'Only student accounts can be approved or rejected';
  end if;

  if p_status = 'approved'
     and v_profile_completed is distinct from true then
    raise exception
      'The student must complete their profile before approval';
  end if;

  -- Perform UPDATE only when status actually changes;
  -- AFTER UPDATE trigger audit_student_approval_change records the single audit entry.
  if v_previous_status is distinct from p_status then
    update public.profiles
    set approval_status = p_status
    where id = p_student_id;
  end if;

  return true;
end;
$$;

revoke all on function public.set_student_approval(uuid, text) from public;
revoke all on function public.set_student_approval(uuid, text) from anon;
grant execute on function public.set_student_approval(uuid, text) to authenticated;
grant execute on function public.set_student_approval(uuid, text) to service_role;

commit;

notify pgrst, 'reload schema';
