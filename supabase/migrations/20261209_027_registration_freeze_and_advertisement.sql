-- Migration 027: Temporary Registration Freeze (Until 12 Dec 2026 8:00 PM IST),
-- 700-Student Registration Cap, Pre-Freeze Login Gate & Site Popup Advertisements
-- Safe & Idempotent.

begin;

-- ============================================================================
-- 1. SERVER-TIME GATE HELPER (Authoritative DB check, anti-bypass)
-- ============================================================================
create or replace function public.get_registration_gate_status()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_freeze_until constant timestamptz := timestamptz '2026-12-12 20:00:00+05:30';
  v_max_students constant integer := 700;
  v_is_frozen boolean;
  v_student_count integer := 0;
  v_can_register boolean;
  v_message text := '';
begin
  v_is_frozen := now() < v_freeze_until;

  select count(*)::integer
  into v_student_count
  from public.profiles
  where lower(trim(coalesce(role, 'student'))) = 'student';

  if v_is_frozen then
    v_can_register := false;
    v_message := 'Registration is closed';
  elsif v_student_count >= v_max_students then
    v_can_register := false;
    v_message := 'Registration Closed. 700 Seats Full.';
  else
    v_can_register := true;
    v_message := 'Registration is open';
  end if;

  return jsonb_build_object(
    'server_now', now(),
    'freeze_until', v_freeze_until,
    'is_frozen', v_is_frozen,
    'registered_count', v_student_count,
    'max_students', v_max_students,
    'can_register', v_can_register,
    'message', v_message
  );
end;
$$;

revoke all on function public.get_registration_gate_status() from public;
grant execute on function public.get_registration_gate_status() to anon, authenticated;

-- ============================================================================
-- 2. DATABASE-LEVEL ENFORCEMENT: BLOCK DIRECT DEVTOOLS / CONSOLE SIGNUP BYPASS
-- ============================================================================
create or replace function public.enforce_registration_freeze_and_cap()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_freeze_until constant timestamptz := timestamptz '2026-12-12 20:00:00+05:30';
  v_max_students constant integer := 700;
  v_role text := 'student';
  v_student_count integer := 0;
begin
  if tg_table_schema = 'public' and tg_table_name = 'profiles' then
    v_role := lower(trim(coalesce(new.role, 'student')));
  elsif tg_table_schema = 'auth' and tg_table_name = 'users' then
    v_role := lower(trim(coalesce(new.raw_app_meta_data ->> 'role', new.raw_user_meta_data ->> 'role', 'student')));
  end if;

  -- Never block Admin / Super Admin accounts
  if v_role in ('admin', 'super_admin') then
    return new;
  end if;

  -- Strict Freeze Period Check (NOW until 12 Dec 2026 8:00 PM IST)
  if now() < v_freeze_until then
    raise exception 'Registration is closed' using errcode = 'P0001';
  end if;

  -- Strict 700-Entry Registration Limit After Unfreeze
  select count(*)::integer
  into v_student_count
  from public.profiles
  where lower(trim(coalesce(role, 'student'))) = 'student';

  if v_student_count >= v_max_students then
    raise exception 'Registration Closed. 700 Seats Full.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_profile_registration_gate on public.profiles;
create trigger trg_enforce_profile_registration_gate
  before insert on public.profiles
  for each row
  execute function public.enforce_registration_freeze_and_cap();

do $$
begin
  drop trigger if exists trg_enforce_auth_signup_gate on auth.users;
  create trigger trg_enforce_auth_signup_gate
    before insert on auth.users
    for each row
    execute function public.enforce_registration_freeze_and_cap();
exception
  when insufficient_privilege then
    null;
end $$;

-- ============================================================================
-- 3. PRE-FREEZE LOGIN CHECK RPC (Only existing pre-freeze student + Admin during freeze)
-- ============================================================================
create or replace function public.check_login_freeze_eligibility(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_freeze_until constant timestamptz := timestamptz '2026-12-12 20:00:00+05:30';
  v_freeze_started constant timestamptz := timestamptz '2026-12-09 14:40:00+05:30';
  v_role text;
  v_created_at timestamptz;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    return jsonb_build_object('allowed', false, 'reason', 'Unauthorized');
  end if;

  select lower(trim(coalesce(role, 'student'))), created_at
  into v_role, v_created_at
  from public.profiles
  where id = p_user_id
  limit 1;

  if not found then
    return jsonb_build_object('allowed', false, 'reason', 'Invalid Login Details');
  end if;

  if v_role in ('admin', 'super_admin') then
    return jsonb_build_object('allowed', true, 'role', v_role);
  end if;

  if now() < v_freeze_until and v_created_at > v_freeze_started then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'Registration is closed. Only existing registered student and Admin can login.'
    );
  end if;

  return jsonb_build_object('allowed', true, 'role', v_role);
end;
$$;

revoke all on function public.check_login_freeze_eligibility(uuid) from public;
grant execute on function public.check_login_freeze_eligibility(uuid) to authenticated;

-- ============================================================================
-- 4. SITE POPUP ADVERTISEMENTS TABLE & ADMIN-ONLY CRUD RLS
-- ============================================================================
create table if not exists public.site_advertisements (
  id text primary key,
  text text not null,
  is_published boolean not null default false,
  expires_at timestamptz null,
  created_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.site_advertisements enable row level security;

revoke all on table public.site_advertisements from anon;
grant select, insert, update, delete on table public.site_advertisements to authenticated;

drop policy if exists "Admins manage site advertisements" on public.site_advertisements;
create policy "Admins manage site advertisements"
  on public.site_advertisements
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Seed exact freeze popup advertisement (auto-disappears after 12 Dec 2026 8:00 PM IST)
insert into public.site_advertisements (id, text, is_published, expires_at)
values (
  'ad_freeze_registration_notice',
  E'Registration will start on 12 December 2026 at 9 PM\nStrictly use your Gmail ID, NOT Somaiya Email ID.\nOnly 700 entries will be accepted. First 700 registrations will be accepted only.',
  true,
  timestamptz '2026-12-12 20:00:00+05:30'
)
on conflict (id) do update
  set text = excluded.text,
      updated_at = now()
  where public.site_advertisements.text like '%Only 200 entries will be accepted%';

-- Public non-PII RPC for visitors opening the main landing page
create or replace function public.get_active_advertisement()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_row record;
begin
  select id, text, is_published, expires_at, created_at, updated_at
  into v_row
  from public.site_advertisements
  where is_published = true
    and (expires_at is null or expires_at > now())
  order by updated_at desc, created_at desc
  limit 1;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'id', v_row.id,
    'text', v_row.text,
    'isPublished', v_row.is_published,
    'expiresAt', v_row.expires_at,
    'createdAt', v_row.created_at,
    'updatedAt', v_row.updated_at
  );
end;
$$;

revoke all on function public.get_active_advertisement() from public;
grant execute on function public.get_active_advertisement() to anon, authenticated;

commit;
