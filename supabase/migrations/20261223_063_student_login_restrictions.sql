-- Migration 063: Admin-Controlled Student Login Restrictions (Silent Login Hold)
-- Safe, Additive & Idempotent
--
-- Keeps affected students' approval_status = 'approved' and license_status = 'activated'
-- (Admin panel continues to show them as Approved / Active).
-- When login restriction is ON for a student, login stays silently in loading state
-- without granting session/Dashboard access or showing any error/blocked message.
--
-- Default restricted students (seeded ONCE, never overwrites Admin toggles on re-run):
--   1. Kheer Thakkar   — sejpalkheer07@gmail.com
--   2. Meghana Sukheja — sukhejameghana@gmail.com
--
-- Admin can toggle ON/OFF, add any new student, or remove any student anytime from Admin Panel.

begin;

-- 1. Optional mirror column on profiles for fast single-row lookup
alter table if exists public.profiles
  add column if not exists login_restricted boolean not null default false;

-- 2. Authoritative restriction list table (works even before or across student profile edits)
create table if not exists public.student_login_restrictions (
  email text primary key,
  student_name text not null default '',
  is_restricted boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by text null
);

alter table public.student_login_restrictions enable row level security;

-- Seed default restricted students (ON by default; never overwrites subsequent Admin changes)
insert into public.student_login_restrictions (email, student_name, is_restricted, updated_by)
values
  ('sejpalkheer07@gmail.com', 'Kheer Thakkar', true, 'system_seed'),
  ('sukhejameghana@gmail.com', 'Meghana Sukheja', true, 'system_seed')
on conflict (email) do nothing;

-- Sync profiles.login_restricted strictly from the table without changing approval/license status
update public.profiles p
set login_restricted = true
from public.student_login_restrictions r
where lower(btrim(coalesce(p.email, ''))) = lower(btrim(r.email))
  and r.is_restricted = true
  and lower(replace(btrim(coalesce(p.role, 'student')), ' ', '_')) = 'student';

-- 3. Security-definer Admin check helper
create or replace function public.is_login_restriction_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and lower(replace(btrim(coalesce(p.role, '')), ' ', '_')) in ('admin', 'super_admin', 'superadmin')
  );
$$;

grant execute on function public.is_login_restriction_admin() to authenticated;

-- 4. Student self-check RPC (NEVER leaks any other student; Admins always get false)
create or replace function public.check_my_login_restricted()
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(btrim(coalesce(auth.jwt()->>'email', '')));
  v_role text := '';
  v_prof_flag boolean := false;
  v_table_flag boolean;
begin
  if v_uid is null then
    return false;
  end if;

  select
    lower(replace(btrim(coalesce(p.role, 'student')), ' ', '_')),
    coalesce(p.login_restricted, false),
    case when v_email = '' then lower(btrim(coalesce(p.email, ''))) else v_email end
  into v_role, v_prof_flag, v_email
  from public.profiles p
  where p.id = v_uid
  limit 1;

  -- Admins are NEVER restricted
  if v_role in ('admin', 'super_admin', 'superadmin') then
    return false;
  end if;

  if v_email <> '' then
    select r.is_restricted
    into v_table_flag
    from public.student_login_restrictions r
    where lower(btrim(r.email)) = v_email
    limit 1;

    if found then
      return coalesce(v_table_flag, false);
    end if;
  end if;

  return coalesce(v_prof_flag, false);
end;
$$;

grant execute on function public.check_my_login_restricted() to authenticated;

-- 5. Admin RPC: list all restriction records
create or replace function public.admin_list_login_restrictions()
returns table (
  email text,
  student_name text,
  is_restricted boolean,
  updated_at timestamptz,
  updated_by text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_login_restriction_admin() then
    raise exception 'Admin access required';
  end if;

  return query
  select
    r.email,
    r.student_name,
    r.is_restricted,
    r.updated_at,
    r.updated_by
  from public.student_login_restrictions r
  order by r.is_restricted desc, lower(r.student_name) asc, lower(r.email) asc;
end;
$$;

grant execute on function public.admin_list_login_restrictions() to authenticated;

-- 6. Admin RPC: turn ON/OFF or add a student to the login restriction list
--    Does NOT change approval_status, license_status, or is_blocked.
create or replace function public.admin_set_student_login_restriction(
  p_email text,
  p_student_name text default '',
  p_is_restricted boolean default true
)
returns table (
  email text,
  student_name text,
  is_restricted boolean,
  updated_at timestamptz,
  updated_by text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := btrim(coalesce(p_student_name, ''));
  v_admin_email text := lower(btrim(coalesce(auth.jwt()->>'email', '')));
begin
  if not public.is_login_restriction_admin() then
    raise exception 'Admin access required';
  end if;

  if v_email = '' or position('@' in v_email) = 0 then
    raise exception 'Valid student email is required';
  end if;

  -- Never allow restricting an admin account
  if exists (
    select 1
    from public.profiles p
    where lower(btrim(coalesce(p.email, ''))) = v_email
      and lower(replace(btrim(coalesce(p.role, '')), ' ', '_')) in ('admin', 'super_admin', 'superadmin')
  ) then
    raise exception 'Cannot restrict an admin account';
  end if;

  if v_name = '' then
    select btrim(coalesce(
      nullif(btrim(concat_ws(' ', nullif(btrim(coalesce(p.first_name, '')), ''), nullif(btrim(coalesce(p.surname, '')), ''))), ''),
      nullif(btrim(coalesce(p.full_name, '')), ''),
      v_email
    ))
    into v_name
    from public.profiles p
    where lower(btrim(coalesce(p.email, ''))) = v_email
    limit 1;
  end if;

  insert into public.student_login_restrictions as r (
    email,
    student_name,
    is_restricted,
    updated_at,
    updated_by
  )
  values (
    v_email,
    coalesce(nullif(v_name, ''), v_email),
    coalesce(p_is_restricted, false),
    now(),
    nullif(v_admin_email, '')
  )
  on conflict (email) do update set
    student_name = case
      when btrim(coalesce(excluded.student_name, '')) <> '' then excluded.student_name
      else r.student_name
    end,
    is_restricted = excluded.is_restricted,
    updated_at = now(),
    updated_by = excluded.updated_by;

  update public.profiles p
  set login_restricted = coalesce(p_is_restricted, false)
  where lower(btrim(coalesce(p.email, ''))) = v_email
    and lower(replace(btrim(coalesce(p.role, 'student')), ' ', '_')) = 'student';

  return query
  select
    r.email,
    r.student_name,
    r.is_restricted,
    r.updated_at,
    r.updated_by
  from public.student_login_restrictions r
  where r.email = v_email;
end;
$$;

grant execute on function public.admin_set_student_login_restriction(text, text, boolean) to authenticated;

-- 7. Admin RPC: remove a student completely from the login restriction list (unrestricts immediately)
create or replace function public.admin_remove_student_login_restriction(
  p_email text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if not public.is_login_restriction_admin() then
    raise exception 'Admin access required';
  end if;

  if v_email = '' then
    return false;
  end if;

  delete from public.student_login_restrictions
  where lower(btrim(email)) = v_email;

  update public.profiles p
  set login_restricted = false
  where lower(btrim(coalesce(p.email, ''))) = v_email
    and lower(replace(btrim(coalesce(p.role, 'student')), ' ', '_')) = 'student';

  return true;
end;
$$;

grant execute on function public.admin_remove_student_login_restriction(text) to authenticated;

-- 8. Strict RLS Policies
drop policy if exists "Admin full access student_login_restrictions" on public.student_login_restrictions;
create policy "Admin full access student_login_restrictions"
  on public.student_login_restrictions for all to authenticated
  using (public.is_login_restriction_admin())
  with check (public.is_login_restriction_admin());

drop policy if exists "Student read own login restriction" on public.student_login_restrictions;
create policy "Student read own login restriction"
  on public.student_login_restrictions for select to authenticated
  using (lower(btrim(email)) = lower(btrim(coalesce(auth.jwt()->>'email', ''))));

-- 9. Enable Realtime so Admin panel & toggles sync instantly
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.student_login_restrictions;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

commit;
