-- Rollback for Phase 3 Migration: 20261129_003_phase3_approval_history.sql
--
-- Restores the exact pre-Phase-3 (Phase 2 verified) definitions and privileges
-- of public.protect_profile_sensitive_fields() and public.set_student_approval(),
-- removes the Phase 3 AFTER UPDATE audit trigger/function, and preserves
-- public.student_approval_audit along with every existing and newly generated
-- audit record.

begin;

-- ============================================================================
-- 1. REMOVE PHASE 3 AFTER UPDATE AUDIT TRIGGER & FUNCTION
-- ============================================================================
drop trigger if exists audit_student_approval_change on public.profiles;
drop function if exists public.audit_student_approval_change();

-- ============================================================================
-- 2. RESTORE EXACT PHASE 2 DEFINITION OF public.protect_profile_sensitive_fields()
-- ============================================================================
create or replace function public.protect_profile_sensitive_fields()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_jwt_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_is_super_admin boolean := false;
  v_is_admin boolean := false;
begin
  -- Allow internal system triggers (e.g. handle_new_user) and SQL Editor / service_role
  if v_uid is null then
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

    -- Protect approval_status against student self-approval and non-student tampering
    if new.approval_status is distinct from old.approval_status then
      if not v_is_admin then
        raise exception 'Students cannot modify approval_status';
      end if;

      if lower(trim(coalesce(old.role, ''))) <> 'student' and not v_is_super_admin then
        raise exception 'Only the Super Admin can change non-student approval status';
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
-- 3. RESTORE EXACT PHASE 2 DEFINITION OF public.set_student_approval()
-- ============================================================================
create or replace function public.set_student_approval(
  p_student_id uuid,
  p_status text
)
returns boolean
language plpgsql
security definer
set search_path to 'pg_catalog'
as $$
declare
    v_role text;
    v_previous_status text;
    v_profile_completed boolean;
    v_email text;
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
        profile_completed,
        email
    into
        v_role,
        v_previous_status,
        v_profile_completed,
        v_email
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

    -- Update and audit only when the status actually changes.
    if v_previous_status is distinct from p_status then

        update public.profiles
        set approval_status = p_status
        where id = p_student_id;

        insert into public.student_approval_audit (
            student_id,
            student_email,
            previous_status,
            new_status,
            changed_by,
            changed_at
        )
        values (
            p_student_id,
            v_email,
            v_previous_status,
            p_status,
            auth.uid(),
            now()
        );

    end if;

    return true;
end;
$$;

revoke all on function public.set_student_approval(uuid, text) from public;
revoke all on function public.set_student_approval(uuid, text) from anon;
grant execute on function public.set_student_approval(uuid, text) to authenticated;
grant execute on function public.set_student_approval(uuid, text) to service_role;

-- ============================================================================
-- 4. PRESERVE public.student_approval_audit DATA, RLS & READ-ONLY AUTH GRANTS
-- (No DROP, TRUNCATE, or DELETE is performed on public.student_approval_audit)
-- ============================================================================
alter table public.student_approval_audit enable row level security;

revoke all on table public.student_approval_audit from public;
revoke all on table public.student_approval_audit from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.student_approval_audit from authenticated;
grant select on table public.student_approval_audit to authenticated;

commit;

notify pgrst, 'reload schema';
