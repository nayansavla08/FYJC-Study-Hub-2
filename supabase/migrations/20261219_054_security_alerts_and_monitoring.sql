-- Migration 054: Admin-Only Security Alerts & Dynamic Watermark Settings
-- Safe & Idempotent: Creates public.security_alerts and public.security_settings
-- with strict RLS so ONLY Admin can read/manage alerts. Students can NEVER view alerts.

begin;

-- 1. Security Alerts table (strictly Admin-readable only)
create table if not exists public.security_alerts (
  id uuid primary key default gen_random_uuid(),
  student_id text not null,
  student_name text,
  student_email text,
  event_type text not null,
  severity text not null default 'low' check (severity in ('low', 'medium', 'high')),
  page_context text,
  details text,
  user_agent text,
  is_reviewed boolean not null default false,
  reviewed_at timestamptz,
  reviewed_by text,
  created_at timestamptz not null default now()
);

create index if not exists idx_security_alerts_created_at
  on public.security_alerts (created_at desc);

create index if not exists idx_security_alerts_unreviewed
  on public.security_alerts (is_reviewed, created_at desc);

create index if not exists idx_security_alerts_student_recent
  on public.security_alerts (student_id, event_type, created_at desc);

alter table public.security_alerts enable row level security;

drop policy if exists "Admins view security alerts" on public.security_alerts;
create policy "Admins view security alerts"
  on public.security_alerts
  for select
  using (public.is_admin());

drop policy if exists "Admins update security alerts" on public.security_alerts;
create policy "Admins update security alerts"
  on public.security_alerts
  for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins delete security alerts" on public.security_alerts;
create policy "Admins delete security alerts"
  on public.security_alerts
  for delete
  using (public.is_admin());

-- No direct INSERT policy for students/anon; all student event logging goes
-- through the validated, rate-limited SECURITY DEFINER RPC below.

-- 2. Security Settings table (single global row for watermark & monitoring toggles)
create table if not exists public.security_settings (
  id text primary key default 'global',
  watermark_enabled boolean not null default true,
  alerts_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by text
);

insert into public.security_settings (id, watermark_enabled, alerts_enabled)
values ('global', true, true)
on conflict (id) do nothing;

alter table public.security_settings enable row level security;

drop policy if exists "Authenticated read security settings" on public.security_settings;
create policy "Authenticated read security settings"
  on public.security_settings
  for select
  using (auth.role() = 'authenticated');

drop policy if exists "Admins manage security settings" on public.security_settings;
create policy "Admins manage security settings"
  on public.security_settings
  for all
  using (public.is_admin())
  with check (public.is_admin());

-- 3. Silent, rate-limited RPC for logging student security/unusual activity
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
  v_student_id text;
  v_clean_event text;
  v_clean_severity text;
  v_alerts_enabled boolean := true;
  v_recent_exists boolean := false;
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

  -- Strict allowlist of event types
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
    'suspicious_activity'
  ) then
    return jsonb_build_object('ok', false, 'skipped', 'invalid_event');
  end if;

  v_clean_severity := lower(trim(coalesce(p_severity, 'low')));
  if v_clean_severity not in ('low', 'medium', 'high') then
    v_clean_severity := 'low';
  end if;

  -- Resolve verified student identity from auth/profiles (cannot be spoofed)
  v_student_id := v_uid::text;
  select
    p.id::text,
    nullif(trim(coalesce(p.full_name, p.name, '')), ''),
    nullif(trim(coalesce(p.email, '')), '')
  into v_student_id, v_name, v_email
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

  -- Rate-limit duplicate events from same student within 10 seconds
  select exists (
    select 1
    from public.security_alerts a
    where a.student_id = v_student_id
      and a.event_type = v_clean_event
      and a.created_at > now() - interval '10 seconds'
  ) into v_recent_exists;

  if v_recent_exists then
    return jsonb_build_object('ok', true, 'skipped', 'rate_limited');
  end if;

  insert into public.security_alerts (
    student_id,
    student_name,
    student_email,
    event_type,
    severity,
    page_context,
    details,
    user_agent
  ) values (
    v_student_id,
    left(coalesce(v_name, 'Student'), 120),
    left(v_email, 160),
    v_clean_event,
    v_clean_severity,
    left(nullif(trim(coalesce(p_page_context, '')), ''), 200),
    left(nullif(trim(coalesce(p_details, '')), ''), 320),
    left(nullif(trim(coalesce(p_user_agent, '')), ''), 260)
  );

  return jsonb_build_object('ok', true);
exception when others then
  -- Fail silently so student flow is never broken or alerted
  return jsonb_build_object('ok', false, 'skipped', 'error');
end;
$$;

revoke all on function public.log_student_security_alert(text, text, text, text, text) from public, anon;
grant execute on function public.log_student_security_alert(text, text, text, text, text) to authenticated;

-- 4. Admin-only helper RPCs
create or replace function public.admin_mark_security_alerts_reviewed(
  p_ids uuid[] default null,
  p_mark_all boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer := 0;
  v_reviewer text;
begin
  if not public.is_admin() then
    raise exception 'Only Admin can manage security alerts.';
  end if;

  v_reviewer := coalesce((auth.jwt() ->> 'email'), auth.uid()::text);

  if coalesce(p_mark_all, false) then
    update public.security_alerts
    set is_reviewed = true,
        reviewed_at = now(),
        reviewed_by = v_reviewer
    where is_reviewed = false;
  elsif p_ids is not null and array_length(p_ids, 1) > 0 then
    update public.security_alerts
    set is_reviewed = true,
        reviewed_at = now(),
        reviewed_by = v_reviewer
    where id = any(p_ids)
      and is_reviewed = false;
  end if;

  get diagnostics v_updated = row_count;
  return jsonb_build_object('ok', true, 'updatedCount', v_updated);
end;
$$;

revoke all on function public.admin_mark_security_alerts_reviewed(uuid[], boolean) from public, anon;
grant execute on function public.admin_mark_security_alerts_reviewed(uuid[], boolean) to authenticated;

create or replace function public.admin_clear_reviewed_security_alerts()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only Admin can clear security alerts.';
  end if;

  delete from public.security_alerts
  where is_reviewed = true;

  get diagnostics v_deleted = row_count;
  return jsonb_build_object('ok', true, 'deletedCount', v_deleted);
end;
$$;

revoke all on function public.admin_clear_reviewed_security_alerts() from public, anon;
grant execute on function public.admin_clear_reviewed_security_alerts() to authenticated;

-- 5. Enable Realtime for instant Admin notifications & live settings sync
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'security_alerts'
    ) then
      alter publication supabase_realtime add table public.security_alerts;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'security_settings'
    ) then
      alter publication supabase_realtime add table public.security_settings;
    end if;
  end if;
exception when others then
  null;
end $$;

commit;

notify pgrst, 'reload schema';
