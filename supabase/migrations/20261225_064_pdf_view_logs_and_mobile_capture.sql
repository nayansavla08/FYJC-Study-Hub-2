-- Migration 064: PDF View Logging + Student Division + Possible Mobile Capture Alerts
-- Safe & Idempotent: Extends public.security_alerts and creates public.pdf_view_logs
-- Strictly Admin-only read/manage via RLS. Students can NEVER read logs or alerts.

begin;

-- 1. Add student_division column to existing security_alerts table
alter table if exists public.security_alerts
  add column if not exists student_division text;

-- 2. PDF View Logs table (strictly Admin-readable only)
create table if not exists public.pdf_view_logs (
  id uuid primary key default gen_random_uuid(),
  student_id text not null,
  student_name text,
  student_email text,
  student_division text,
  pdf_name text not null,
  page_context text,
  device_type text not null default 'Desktop' check (device_type in ('Mobile', 'Tablet', 'Desktop')),
  browser_name text,
  user_agent text,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  duration_seconds integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_pdf_view_logs_opened_at
  on public.pdf_view_logs (opened_at desc);

create index if not exists idx_pdf_view_logs_pdf_name
  on public.pdf_view_logs (pdf_name, opened_at desc);

create index if not exists idx_pdf_view_logs_student
  on public.pdf_view_logs (student_id, opened_at desc);

alter table public.pdf_view_logs enable row level security;

drop policy if exists "Admins view pdf view logs" on public.pdf_view_logs;
create policy "Admins view pdf view logs"
  on public.pdf_view_logs
  for select
  using (public.is_admin());

drop policy if exists "Admins delete pdf view logs" on public.pdf_view_logs;
create policy "Admins delete pdf view logs"
  on public.pdf_view_logs
  for delete
  using (public.is_admin());

-- No direct INSERT/UPDATE policy for students or anon;
-- all writes go through verified SECURITY DEFINER RPCs below.

-- 3. Update log_student_security_alert to allow 'possible_mobile_capture' and capture student_division
create or replace function public.log_student_security_alert(
  p_event_type text,
  p_page_context text default null,
  p_details text default null,
  p_severity text default 'low',
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_email text;
  v_name text;
  v_division text;
  v_student_id text;
  v_clean_event text;
  v_clean_severity text;
  v_alerts_enabled boolean := true;
  v_recent_exists boolean := false;
  v_cooldown interval := interval '10 seconds';
begin
  v_uid := auth.uid();
  if v_uid is null then
    return jsonb_build_object('ok', false, 'skipped', 'unauthenticated');
  end if;

  -- Never log Admin actions
  if public.is_admin() then
    return jsonb_build_object('ok', true, 'skipped', 'admin');
  end if;

  -- Respect Admin monitoring toggle
  select coalesce(s.alerts_enabled, true)
    into v_alerts_enabled
  from public.security_settings s
  where s.id = 'global'
  limit 1;

  if not coalesce(v_alerts_enabled, true) then
    return jsonb_build_object('ok', true, 'skipped', 'disabled');
  end if;

  -- Strict allowlist of event types (now includes possible_mobile_capture)
  v_clean_event := lower(trim(coalesce(p_event_type, '')));
  if v_clean_event not in (
    'print_screen',
    'screenshot_shortcut',
    'devtools_shortcut',
    'save_shortcut',
    'print_attempt',
    'copy_attempt',
    'context_menu',
    'tab_switch',
    'window_blur',
    'fullscreen_exit',
    'multiple_tab_switches',
    'possible_mobile_capture',
    'suspicious_activity'
  ) then
    return jsonb_build_object('ok', false, 'skipped', 'invalid_event');
  end if;

  v_clean_severity := lower(trim(coalesce(p_severity, 'low')));
  if v_clean_severity not in ('low', 'medium', 'high') then
    v_clean_severity := 'low';
  end if;

  -- Resolve verified student identity + division from auth/profiles (cannot be spoofed)
  v_student_id := v_uid::text;
  select
    p.id::text,
    nullif(trim(coalesce(p.full_name, p.name, '')), ''),
    nullif(trim(coalesce(p.email, '')), ''),
    nullif(trim(coalesce(p.division, p.class_name, '')), '')
  into v_student_id, v_name, v_email, v_division
  from public.profiles p
  where p.id::text = v_uid::text
     or lower(p.email) = lower(coalesce((auth.jwt() ->> 'email'), ''))
  limit 1;

  if v_student_id is null then
    v_student_id := v_uid::text;
  end if;
  if v_email is null then
    v_email := nullif(trim(coalesce((auth.jwt() ->> 'email'), '')), '');
  end if;

  -- Slightly shorter cooldown for possible_mobile_capture so rapid app-switching logs clearly
  if v_clean_event = 'possible_mobile_capture' then
    v_cooldown := interval '6 seconds';
  end if;

  select exists (
    select 1
    from public.security_alerts a
    where a.student_id = v_student_id
      and a.event_type = v_clean_event
      and a.created_at > now() - v_cooldown
  ) into v_recent_exists;

  if v_recent_exists then
    return jsonb_build_object('ok', true, 'skipped', 'rate_limited');
  end if;

  insert into public.security_alerts (
    student_id,
    student_name,
    student_email,
    student_division,
    event_type,
    severity,
    page_context,
    details,
    user_agent
  ) values (
    v_student_id,
    left(coalesce(v_name, 'Student'), 120),
    left(v_email, 160),
    left(v_division, 40),
    v_clean_event,
    v_clean_severity,
    left(nullif(trim(coalesce(p_page_context, '')), ''), 200),
    left(nullif(trim(coalesce(p_details, '')), ''), 320),
    left(nullif(trim(coalesce(p_user_agent, '')), ''), 260)
  );

  return jsonb_build_object('ok', true);
exception when others then
  return jsonb_build_object('ok', false, 'skipped', 'error');
end;
$$;

revoke all on function public.log_student_security_alert(text, text, text, text, text) from public, anon;
grant execute on function public.log_student_security_alert(text, text, text, text, text) to authenticated;

-- 4. Silent RPC: Log when a student opens a PDF
create or replace function public.log_student_pdf_view_open(
  p_pdf_name text,
  p_page_context text default null,
  p_device_type text default 'Desktop',
  p_browser_name text default null,
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_student_id text;
  v_name text;
  v_email text;
  v_division text;
  v_device text;
  v_log_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null then
    return jsonb_build_object('ok', false, 'skipped', 'unauthenticated');
  end if;

  -- Never log Admin PDF opens
  if public.is_admin() then
    return jsonb_build_object('ok', true, 'skipped', 'admin');
  end if;

  v_device := trim(coalesce(p_device_type, 'Desktop'));
  if v_device not in ('Mobile', 'Tablet', 'Desktop') then
    v_device := 'Desktop';
  end if;

  v_student_id := v_uid::text;
  select
    p.id::text,
    nullif(trim(coalesce(p.full_name, p.name, '')), ''),
    nullif(trim(coalesce(p.email, '')), ''),
    nullif(trim(coalesce(p.division, p.class_name, '')), '')
  into v_student_id, v_name, v_email, v_division
  from public.profiles p
  where p.id::text = v_uid::text
     or lower(p.email) = lower(coalesce((auth.jwt() ->> 'email'), ''))
  limit 1;

  if v_student_id is null then
    v_student_id := v_uid::text;
  end if;
  if v_email is null then
    v_email := nullif(trim(coalesce((auth.jwt() ->> 'email'), '')), '');
  end if;

  insert into public.pdf_view_logs (
    student_id,
    student_name,
    student_email,
    student_division,
    pdf_name,
    page_context,
    device_type,
    browser_name,
    user_agent,
    opened_at,
    duration_seconds,
    is_active
  ) values (
    v_student_id,
    left(coalesce(v_name, 'Student'), 120),
    left(v_email, 160),
    left(v_division, 40),
    left(coalesce(nullif(trim(p_pdf_name), ''), 'Document'), 240),
    left(nullif(trim(coalesce(p_page_context, '')), ''), 200),
    v_device,
    left(nullif(trim(coalesce(p_browser_name, '')), ''), 60),
    left(nullif(trim(coalesce(p_user_agent, '')), ''), 260),
    now(),
    0,
    true
  )
  returning id into v_log_id;

  return jsonb_build_object('ok', true, 'logId', v_log_id);
exception when others then
  return jsonb_build_object('ok', false, 'skipped', 'error');
end;
$$;

revoke all on function public.log_student_pdf_view_open(text, text, text, text, text) from public, anon;
grant execute on function public.log_student_pdf_view_open(text, text, text, text, text) to authenticated;

-- 5. Silent RPC: Update how long a student kept a PDF open (owner-verified only)
create or replace function public.log_student_pdf_view_update(
  p_log_id uuid,
  p_duration_seconds integer default 0,
  p_closed boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_student_id text;
  v_safe_duration integer;
begin
  v_uid := auth.uid();
  if v_uid is null or p_log_id is null then
    return jsonb_build_object('ok', false);
  end if;

  v_student_id := v_uid::text;
  select p.id::text
    into v_student_id
  from public.profiles p
  where p.id::text = v_uid::text
     or lower(p.email) = lower(coalesce((auth.jwt() ->> 'email'), ''))
  limit 1;

  v_safe_duration := greatest(0, least(86400, coalesce(p_duration_seconds, 0)));

  update public.pdf_view_logs
  set duration_seconds = greatest(duration_seconds, v_safe_duration),
      closed_at = case when coalesce(p_closed, false) then now() else closed_at end,
      is_active = case when coalesce(p_closed, false) then false else is_active end
  where id = p_log_id
    and (student_id = v_uid::text or student_id = coalesce(v_student_id, v_uid::text));

  return jsonb_build_object('ok', true);
exception when others then
  return jsonb_build_object('ok', false);
end;
$$;

revoke all on function public.log_student_pdf_view_update(uuid, integer, boolean) from public, anon;
grant execute on function public.log_student_pdf_view_update(uuid, integer, boolean) to authenticated;

-- 6. Admin helper to clear old PDF view logs
create or replace function public.admin_clear_pdf_view_logs()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only Admin can clear PDF view logs.';
  end if;
  delete from public.pdf_view_logs;
  get diagnostics v_deleted = row_count;
  return jsonb_build_object('ok', true, 'deletedCount', v_deleted);
end;
$$;

revoke all on function public.admin_clear_pdf_view_logs() from public, anon;
grant execute on function public.admin_clear_pdf_view_logs() to authenticated;

-- 7. Enable Realtime on pdf_view_logs for live Admin tracking
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'pdf_view_logs'
    ) then
      alter publication supabase_realtime add table public.pdf_view_logs;
    end if;
  end if;
exception when others then
  null;
end $$;

commit;

notify pgrst, 'reload schema';
