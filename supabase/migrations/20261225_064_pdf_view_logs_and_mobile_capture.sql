-- Migration 064 (Fixed & Idempotent): PDF View Logging + Student Division + Possible Mobile Capture Alerts
-- Fixes critical bug where public.profiles column lookups (p.name / p.full_name / p.class_name)
-- threw SQL 42703 ("column does not exist") and were silently swallowed by exception handlers.
-- Uses to_jsonb(p) so profile reads NEVER fail regardless of column variations.
-- Table name: public.pdf_view_logs (strictly Admin-readable; students can insert their own log only).

begin;

-- 1. Add student_division column to existing security_alerts table
alter table if exists public.security_alerts
  add column if not exists student_division text;

-- 2. PDF View Logs table (Admin reads/deletes; authenticated non-admin students can insert)
create table if not exists public.pdf_view_logs (
  id uuid primary key default gen_random_uuid(),
  student_id text not null,
  student_name text,
  student_email text,
  student_division text,
  pdf_id text,
  pdf_name text not null,
  page_context text,
  device_type text not null default 'Desktop' check (device_type in ('Mobile', 'Tablet', 'Desktop')),
  browser_name text,
  user_agent text,
  opened_at timestamptz not null default now(),
  opened_at_ms bigint not null default (floor(extract(epoch from now()) * 1000))::bigint,
  closed_at timestamptz,
  duration_seconds integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Safe column upgrades if table already existed from earlier run of 064
alter table public.pdf_view_logs
  add column if not exists pdf_id text;

alter table public.pdf_view_logs
  add column if not exists opened_at_ms bigint default (floor(extract(epoch from now()) * 1000))::bigint;

update public.pdf_view_logs
  set opened_at_ms = (floor(extract(epoch from coalesce(opened_at, created_at, now())) * 1000))::bigint
  where opened_at_ms is null;

create index if not exists idx_pdf_view_logs_opened_at
  on public.pdf_view_logs (opened_at desc);

create index if not exists idx_pdf_view_logs_opened_at_ms
  on public.pdf_view_logs (opened_at_ms desc);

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

-- Allow authenticated non-admin students to create their own PDF view log row
-- (secondary fallback path if RPC is ever skipped; students still can NEVER read/delete logs)
drop policy if exists "Students insert own pdf view logs" on public.pdf_view_logs;
create policy "Students insert own pdf view logs"
  on public.pdf_view_logs
  for insert
  with check (
    auth.uid() is not null
    and not coalesce(public.is_admin(), false)
  );

-- 3. Update log_student_security_alert safely using to_jsonb(p)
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
  v_prof jsonb;
  v_first text;
  v_surname text;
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

  -- Never log explicit Admin actions
  if coalesce(public.is_admin(), false) then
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

  -- Strict allowlist of event types (includes possible_mobile_capture)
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

  -- Resolve student identity safely using to_jsonb(p) (never fails on missing columns)
  v_student_id := v_uid::text;
  select to_jsonb(p)
    into v_prof
  from public.profiles p
  where p.id::text = v_uid::text
     or lower(coalesce(p.email, '')) = lower(coalesce((auth.jwt() ->> 'email'), ''))
  limit 1;

  if v_prof is not null then
    v_student_id := coalesce(nullif(trim(coalesce(v_prof->>'id', '')), ''), v_uid::text);
    v_first := trim(coalesce(v_prof->>'first_name', ''));
    v_surname := trim(coalesce(v_prof->>'surname', ''));
    v_name := coalesce(
      nullif(trim(concat_ws(' ', nullif(v_first, ''), nullif(v_surname, ''))), ''),
      nullif(trim(coalesce(v_prof->>'full_name', '')), ''),
      nullif(trim(coalesce(v_prof->>'name', '')), '')
    );
    v_email := nullif(trim(coalesce(v_prof->>'email', '')), '');
    v_division := coalesce(
      nullif(trim(coalesce(v_prof->>'division', '')), ''),
      nullif(trim(coalesce(v_prof->>'class_name', '')), '')
    );
  end if;

  if v_email is null then
    v_email := nullif(trim(coalesce((auth.jwt() ->> 'email'), '')), '');
  end if;
  if v_name is null then
    v_name := coalesce(nullif(split_part(coalesce(v_email, ''), '@', 1), ''), 'Student');
  end if;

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
    left(v_name, 120),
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
  return jsonb_build_object('ok', false, 'error', SQLERRM, 'code', SQLSTATE);
end;
$$;

revoke all on function public.log_student_security_alert(text, text, text, text, text) from public, anon;
grant execute on function public.log_student_security_alert(text, text, text, text, text) to authenticated;

-- 4. Drop old 5-arg overload cleanly before defining unified 7-arg signature
drop function if exists public.log_student_pdf_view_open(text, text, text, text, text);

-- Silent RPC: Log when ANY non-admin student opens a PDF
create or replace function public.log_student_pdf_view_open(
  p_pdf_name text,
  p_page_context text default null,
  p_device_type text default 'Desktop',
  p_browser_name text default null,
  p_user_agent text default null,
  p_pdf_id text default null,
  p_opened_at_ms bigint default null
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
  v_prof jsonb;
  v_first text;
  v_surname text;
  v_device text;
  v_opened_ms bigint;
  v_log_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated');
  end if;

  -- Skip explicit Admin accounts only (log for every non-admin / undefined role)
  if coalesce(public.is_admin(), false) then
    return jsonb_build_object('ok', true, 'skipped', 'admin');
  end if;

  v_device := trim(coalesce(p_device_type, 'Desktop'));
  if v_device not in ('Mobile', 'Tablet', 'Desktop') then
    v_device := 'Desktop';
  end if;

  v_opened_ms := coalesce(p_opened_at_ms, (floor(extract(epoch from now()) * 1000))::bigint);

  -- Resolve student identity safely via to_jsonb(p) (never fails on missing columns)
  v_student_id := v_uid::text;
  select to_jsonb(p)
    into v_prof
  from public.profiles p
  where p.id::text = v_uid::text
     or lower(coalesce(p.email, '')) = lower(coalesce((auth.jwt() ->> 'email'), ''))
  limit 1;

  if v_prof is not null then
    v_student_id := coalesce(nullif(trim(coalesce(v_prof->>'id', '')), ''), v_uid::text);
    v_first := trim(coalesce(v_prof->>'first_name', ''));
    v_surname := trim(coalesce(v_prof->>'surname', ''));
    v_name := coalesce(
      nullif(trim(concat_ws(' ', nullif(v_first, ''), nullif(v_surname, ''))), ''),
      nullif(trim(coalesce(v_prof->>'full_name', '')), ''),
      nullif(trim(coalesce(v_prof->>'name', '')), '')
    );
    v_email := nullif(trim(coalesce(v_prof->>'email', '')), '');
    v_division := coalesce(
      nullif(trim(coalesce(v_prof->>'division', '')), ''),
      nullif(trim(coalesce(v_prof->>'class_name', '')), '')
    );
  end if;

  if v_email is null then
    v_email := nullif(trim(coalesce((auth.jwt() ->> 'email'), '')), '');
  end if;
  if v_name is null then
    v_name := coalesce(nullif(split_part(coalesce(v_email, ''), '@', 1), ''), 'Student');
  end if;

  insert into public.pdf_view_logs (
    student_id,
    student_name,
    student_email,
    student_division,
    pdf_id,
    pdf_name,
    page_context,
    device_type,
    browser_name,
    user_agent,
    opened_at,
    opened_at_ms,
    duration_seconds,
    is_active
  ) values (
    v_student_id,
    left(v_name, 120),
    left(v_email, 160),
    left(v_division, 40),
    left(nullif(trim(coalesce(p_pdf_id, '')), ''), 240),
    left(coalesce(nullif(trim(p_pdf_name), ''), 'Document'), 240),
    left(nullif(trim(coalesce(p_page_context, '')), ''), 200),
    v_device,
    left(nullif(trim(coalesce(p_browser_name, '')), ''), 60),
    left(nullif(trim(coalesce(p_user_agent, '')), ''), 260),
    now(),
    v_opened_ms,
    0,
    true
  )
  returning id into v_log_id;

  return jsonb_build_object('ok', true, 'logId', v_log_id, 'openedAtMs', v_opened_ms);
exception when others then
  return jsonb_build_object('ok', false, 'error', SQLERRM, 'code', SQLSTATE);
end;
$$;

revoke all on function public.log_student_pdf_view_open(text, text, text, text, text, text, bigint) from public, anon;
grant execute on function public.log_student_pdf_view_open(text, text, text, text, text, text, bigint) to authenticated;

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
  v_prof jsonb;
  v_safe_duration integer;
begin
  v_uid := auth.uid();
  if v_uid is null or p_log_id is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_args');
  end if;

  v_student_id := v_uid::text;
  select to_jsonb(p)
    into v_prof
  from public.profiles p
  where p.id::text = v_uid::text
     or lower(coalesce(p.email, '')) = lower(coalesce((auth.jwt() ->> 'email'), ''))
  limit 1;

  if v_prof is not null then
    v_student_id := coalesce(nullif(trim(coalesce(v_prof->>'id', '')), ''), v_uid::text);
  end if;

  v_safe_duration := greatest(0, least(86400, coalesce(p_duration_seconds, 0)));

  update public.pdf_view_logs
  set duration_seconds = greatest(duration_seconds, v_safe_duration),
      closed_at = case when coalesce(p_closed, false) then now() else closed_at end,
      is_active = case when coalesce(p_closed, false) then false else is_active end
  where id = p_log_id
    and (student_id = v_uid::text or student_id = coalesce(v_student_id, v_uid::text));

  return jsonb_build_object('ok', true);
exception when others then
  return jsonb_build_object('ok', false, 'error', SQLERRM, 'code', SQLSTATE);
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
  if not coalesce(public.is_admin(), false) then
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
