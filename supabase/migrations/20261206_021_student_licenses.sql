-- Migration 021: Student Account Licenses & License Audit Logs
-- Safe, Additive & Idempotent (Does NOT alter or break any existing Supabase tables)

begin;

-- ============================================================================
-- 1. STUDENT LICENSES TABLE
-- ============================================================================
create table if not exists public.student_licenses (
  student_id uuid primary key references public.profiles(id) on delete cascade,
  license_status text not null default 'AWAITING'
    check (license_status in ('AWAITING', 'ACTIVATED', 'REJECTED', 'DEACTIVATED')),
  license_key text not null default ''
    check (
      license_key = ''
      or license_key ~ '^[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}-[A-HJ-NP-Za-km-z2-9]{4}$'
    ),
  valid_till text not null default '',
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Guarantee 100% unique AI License Keys across all students (ignoring dashes/empty before approval)
create unique index if not exists student_licenses_unique_key_idx
  on public.student_licenses (license_key)
  where license_key <> '';

create index if not exists student_licenses_status_idx
  on public.student_licenses (license_status);

alter table public.student_licenses enable row level security;

revoke all on table public.student_licenses from public, anon;
grant select, insert, update, delete on table public.student_licenses to authenticated;

drop policy if exists "Students read own license" on public.student_licenses;
create policy "Students read own license"
  on public.student_licenses
  for select
  to authenticated
  using (student_id = auth.uid() or public.is_admin());

drop policy if exists "Admins manage student licenses" on public.student_licenses;
create policy "Admins manage student licenses"
  on public.student_licenses
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- 2. LICENSE AUDIT LOGS TABLE (ADMIN-ONLY VISIBILITY)
-- ============================================================================
create table if not exists public.license_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users(id) on delete set null,
  admin_email text not null default '',
  action text not null
    check (action in ('APPROVE', 'REJECT', 'DEACTIVATE', 'ACTIVATE', 'UPDATE_VALID_TILL')),
  target_student_id uuid references public.profiles(id) on delete set null,
  target_student_name text not null default '',
  target_student_email text not null default '',
  details text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists license_audit_logs_created_at_idx
  on public.license_audit_logs (created_at desc);

create index if not exists license_audit_logs_student_idx
  on public.license_audit_logs (target_student_id);

alter table public.license_audit_logs enable row level security;

revoke all on table public.license_audit_logs from public, anon;
grant select, insert on table public.license_audit_logs to authenticated;

drop policy if exists "Admins manage license audit logs" on public.license_audit_logs;
create policy "Admins manage license audit logs"
  on public.license_audit_logs
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- 3. AUTOMATIC PROFILE -> LICENSE STATUS SYNCHRONIZATION TRIGGER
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
begin
  if v_role <> 'student' then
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
  after insert or update of approval_status, is_blocked, profile_completed, is_profile_saved, profile_locked
  on public.profiles
  for each row
  execute function public.sync_student_license_from_profile();

-- ============================================================================
-- 4. SAFE BACKFILL FOR EXISTING REGISTERED STUDENTS
-- ============================================================================
insert into public.student_licenses (student_id, license_status, license_key, valid_till)
select
  p.id,
  case
    when coalesce(p.is_blocked, false) then 'DEACTIVATED'
    when lower(trim(coalesce(p.approval_status, ''))) = 'rejected' then 'REJECTED'
    else 'AWAITING'
  end,
  '',
  ''
from public.profiles p
where lower(trim(coalesce(p.role, ''))) = 'student'
on conflict (student_id) do nothing;

commit;

notify pgrst, 'reload schema';
