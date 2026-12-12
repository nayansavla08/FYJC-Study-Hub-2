-- Migration 037: Remove ALL Student Registration Limits, Caps, Quotas, Freezes & Deadlines Completely
-- Safe, Additive & Idempotent
-- Unlimited student registrations allowed 24x7 with Email Verification -> Login -> Complete Profile -> Save -> Admin Approval

begin;

-- ============================================================================
-- 1. DROP ALL REGISTRATION LIMIT / FREEZE / CAP TRIGGERS ON PROFILES, STUDENTS & AUTH.USERS
-- ============================================================================
drop trigger if exists trg_enforce_profile_registration_gate on public.profiles;
drop trigger if exists trg_enforce_student_registration_gate on public.profiles;

do $$
begin
  if to_regclass('public.students') is not null then
    execute 'drop trigger if exists trg_enforce_student_registration_gate on public.students';
    execute 'drop trigger if exists trg_enforce_profile_registration_gate on public.students';
  end if;
end $$;

do $$
begin
  drop trigger if exists trg_enforce_auth_signup_gate on auth.users;
exception
  when insufficient_privilege then
    null;
end $$;

-- Dynamically drop any custom trigger on profiles/students/auth.users that checks registration cap/limit/freeze/quota
do $$
declare
  rec record;
begin
  for rec in
    select
      n.nspname as schema_name,
      c.relname as table_name,
      t.tgname as trigger_name
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    join pg_proc p on p.oid = t.tgfoid
    where not t.tgisinternal
      and (
        (n.nspname = 'public' and c.relname in ('profiles', 'students'))
        or (n.nspname = 'auth' and c.relname = 'users')
      )
      and (
        t.tgname ~* '(freeze|cap|limit|quota|seat|gate|deadline)'
        or p.proname ~* '(freeze|cap|limit|quota|seat|registration_gate)'
        or pg_get_functiondef(p.oid) ~* '(700\s*seats|seats\s*full|v_max_students|max_users|limit_reached|registration\s*closed|registration_limit)'
      )
      and p.proname not in ('handle_new_user', 'protect_profile_sensitive_fields')
  loop
    begin
      execute format('drop trigger if exists %I on %I.%I', rec.trigger_name, rec.schema_name, rec.table_name);
    exception
      when insufficient_privilege then
        null;
    end;
  end loop;
end $$;

-- ============================================================================
-- 2. NEUTRALIZE GATE FUNCTIONS SO NO LEGACY CALLER CAN BLOCK REGISTRATION
-- ============================================================================
create or replace function public.enforce_registration_freeze_and_cap()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  return new;
end;
$$;

create or replace function public.get_registration_gate_status()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_student_count integer := 0;
begin
  select count(*)::integer
  into v_student_count
  from public.profiles
  where lower(trim(coalesce(role, 'student'))) = 'student';

  return jsonb_build_object(
    'server_now', now(),
    'is_frozen', false,
    'registered_count', v_student_count,
    'max_students', null,
    'limit_reached', false,
    'can_register', true,
    'message', 'Registration is open'
  );
end;
$$;

revoke all on function public.get_registration_gate_status() from public;
grant execute on function public.get_registration_gate_status() to anon, authenticated;

create or replace function public.check_login_freeze_eligibility(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_role text;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    return jsonb_build_object('allowed', false, 'reason', 'Unauthorized');
  end if;

  select lower(trim(coalesce(role, 'student')))
  into v_role
  from public.profiles
  where id = p_user_id
  limit 1;

  if not found then
    return jsonb_build_object('allowed', false, 'reason', 'Invalid Login Details');
  end if;

  return jsonb_build_object('allowed', true, 'role', v_role);
end;
$$;

revoke all on function public.check_login_freeze_eligibility(uuid) from public;
grant execute on function public.check_login_freeze_eligibility(uuid) to authenticated;

-- Unpublish any legacy freeze / 700-seat notice if site_advertisements exists
do $$
begin
  if to_regclass('public.site_advertisements') is not null then
    update public.site_advertisements
    set is_published = false,
        updated_at = now()
    where id = 'ad_freeze_registration_notice'
       or text ~* '(700\s*entries|first\s*700|seats\s*full|registration\s*will\s*start)';
  end if;
end $$;

-- ============================================================================
-- 3. ENSURE UNLIMITED SIGNUP & EMAIL-ONLY PROFILE INITIALIZATION WORKS 24x7
-- ============================================================================
do $$
declare
  v_col text;
  v_tbl text;
begin
  foreach v_tbl in array array['profiles', 'students'] loop
    if to_regclass('public.' || v_tbl) is not null then
      foreach v_col in array array[
        'first_name',
        'surname',
        'full_name',
        'name',
        'division',
        'batch',
        'roll_no',
        'seat_no',
        'phone'
      ] loop
        if exists (
          select 1
          from information_schema.columns c
          where c.table_schema = 'public'
            and c.table_name = v_tbl
            and c.column_name = v_col
            and c.is_nullable = 'NO'
        ) then
          execute format('alter table public.%I alter column %I drop not null', v_tbl, v_col);
        end if;
      end loop;
    end if;
  end loop;
end $$;

grant usage on schema public to anon, authenticated;
grant select, insert, update on table public.profiles to authenticated;
grant execute on function public.ensure_student_profile_after_signup(uuid, text, text, text) to anon, authenticated, service_role;
grant execute on function public.check_email_already_registered(text) to anon, authenticated, service_role;
grant execute on function public.sync_missing_student_profiles() to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
