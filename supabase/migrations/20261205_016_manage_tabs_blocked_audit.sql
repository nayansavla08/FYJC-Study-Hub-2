-- Migration 016: Backend Student Blocking Enforcement, Admin Audit Logs & Profile Subject Stream
-- Safe & Idempotent.

begin;

-- ============================================================================
-- 1. ADD BLOCKING & SUBJECT STREAM COLUMNS TO public.profiles
-- ============================================================================
alter table public.profiles
  add column if not exists is_blocked boolean not null default false,
  add column if not exists blocked_at timestamptz,
  add column if not exists blocked_by uuid references auth.users(id) on delete set null,
  add column if not exists subject_stream text not null default '';

create index if not exists profiles_is_blocked_idx
  on public.profiles (is_blocked);

-- ============================================================================
-- 2. ADMIN AUDIT LOGS TABLE (ADMIN-ONLY VISIBILITY)
-- ============================================================================
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users(id) on delete set null,
  admin_email text not null default '',
  action text not null check (action in ('approve', 'reject', 'block', 'unblock', 'edit', 'delete')),
  target_student_id uuid,
  target_student_email text not null default '',
  target_student_name text not null default '',
  details text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_logs_created_at_idx
  on public.admin_audit_logs (created_at desc);

alter table public.admin_audit_logs enable row level security;
revoke all on table public.admin_audit_logs from public, anon;
grant select, insert on table public.admin_audit_logs to authenticated;

drop policy if exists "Admins view and write audit logs" on public.admin_audit_logs;
create policy "Admins view and write audit logs"
  on public.admin_audit_logs
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- 3. ENFORCE BLOCKING IN is_approved_student() (PROTECTS ALL RLS & STORAGE)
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
    );
$$;

revoke all on function public.is_approved_student() from public, anon;
grant execute on function public.is_approved_student() to authenticated;

-- ============================================================================
-- 4. HARDEN protect_profile_sensitive_fields() AGAINST STUDENT TAMPERING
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
      new.is_blocked := false;
      new.blocked_at := null;
      new.blocked_by := null;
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

    if (new.role is distinct from old.role) and not v_is_super_admin then
      raise exception 'Only the Super Admin can modify roles';
    end if;

    if (new.approval_status is distinct from old.approval_status) and not v_is_admin then
      raise exception 'Students cannot modify approval_status';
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
-- 5. ADMIN RPCS FOR APPROVE / REJECT / BLOCK / UNBLOCK / AUDIT LOGGING
-- ============================================================================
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
begin
  if v_admin_uid is null or not public.is_admin() then
    raise exception 'Only an Admin can approve or reject students';
  end if;

  if p_status is null or p_status not in ('pending', 'approved', 'rejected') then
    raise exception 'Invalid approval status';
  end if;

  select role, email, trim(coalesce(first_name, '') || ' ' || coalesce(surname, '')), approval_status
  into v_role, v_email, v_name, v_previous_status
  from public.profiles
  where id = p_student_id
  for update;

  if not found then
    raise exception 'Student profile not found';
  end if;

  if lower(trim(coalesce(v_role, ''))) <> 'student' then
    raise exception 'Only student accounts can be approved or rejected';
  end if;

  if v_previous_status is distinct from p_status then
    update public.profiles
    set approval_status = p_status,
        updated_at = now()
    where id = p_student_id;

    if p_status in ('approved', 'rejected') then
      insert into public.admin_audit_logs (
        admin_id,
        admin_email,
        action,
        target_student_id,
        target_student_email,
        target_student_name,
        details
      )
      values (
        v_admin_uid,
        v_admin_email,
        case when p_status = 'approved' then 'approve' else 'reject' end,
        p_student_id,
        coalesce(v_email, ''),
        coalesce(nullif(v_name, ''), coalesce(v_email, 'Student')),
        format('Changed approval status from %s to %s', coalesce(v_previous_status, 'pending'), p_status)
      );
    end if;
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
begin
  if v_admin_uid is null or not public.is_admin() then
    raise exception 'Only an Admin can block or unblock students';
  end if;

  select role, email, trim(coalesce(first_name, '') || ' ' || coalesce(surname, ''))
  into v_role, v_email, v_name
  from public.profiles
  where id = p_student_id
  for update;

  if not found then
    raise exception 'Student profile not found';
  end if;

  if lower(trim(coalesce(v_role, ''))) <> 'student' then
    raise exception 'Only student accounts can be blocked or unblocked';
  end if;

  update public.profiles
  set is_blocked = coalesce(p_blocked, false),
      blocked_at = case when coalesce(p_blocked, false) then now() else null end,
      blocked_by = case when coalesce(p_blocked, false) then v_admin_uid else null end,
      updated_at = now()
  where id = p_student_id;

  insert into public.admin_audit_logs (
    admin_id,
    admin_email,
    action,
    target_student_id,
    target_student_email,
    target_student_name,
    details
  )
  values (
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
