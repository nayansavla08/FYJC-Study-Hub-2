-- Migration 060: Anti-Sharing + Single-Device Active Sessions + Duplicate Name Prevention
-- Safe, Additive & Idempotent
--
-- Adds:
--   1. public.active_sessions table (user_id, device_id, device_info, student_name, student_email, meeting_id, last_active)
--   2. device_id & device_info columns on meeting_participants, attendance, and join_requests
--   3. RLS policies & Realtime publication for active_sessions and meeting_audit_logs
--   4. SECURITY DEFINER RPCs:
--        - claim_active_session(p_device_id, p_device_info, p_meeting_id)
--        - heartbeat_active_session(p_device_id, p_meeting_id)
--        - release_active_session(p_device_id)
--        - clear_meeting_active_sessions(p_meeting_id)
--        - check_duplicate_meeting_participant(p_meeting_id, p_display_name, p_device_id)
--   5. Updated submit_student_join_request() enforcing:
--        - Complete profile (First Name + Surname) locked from public.profiles
--        - Single-device 60-minute session lock + Admin account-sharing alert
--        - Duplicate user_id / display_name blocking per meeting
--        - 150-participant limit & fresh retry after decline

begin;

-- 1. Single-device active session tracking table
create table if not exists public.active_sessions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  device_id text not null,
  device_info text not null default '',
  student_name text not null default '',
  student_email text not null default '',
  meeting_id uuid null references public.meetings(id) on delete set null,
  last_active timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_active_sessions_last_active
  on public.active_sessions (last_active desc);

create index if not exists idx_active_sessions_meeting
  on public.active_sessions (meeting_id)
  where meeting_id is not null;

alter table public.active_sessions enable row level security;

drop policy if exists "Admin full access active_sessions" on public.active_sessions;
create policy "Admin full access active_sessions"
  on public.active_sessions for all to authenticated
  using (public.is_meeting_admin())
  with check (public.is_meeting_admin());

drop policy if exists "Users read own active_session" on public.active_sessions;
create policy "Users read own active_session"
  on public.active_sessions for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "Users insert own active_session" on public.active_sessions;
create policy "Users insert own active_session"
  on public.active_sessions for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Users update own active_session" on public.active_sessions;
create policy "Users update own active_session"
  on public.active_sessions for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Users delete own active_session" on public.active_sessions;
create policy "Users delete own active_session"
  on public.active_sessions for delete to authenticated
  using (user_id = auth.uid());

-- 2. Add device tracking columns to meeting tables
alter table public.meeting_participants
  add column if not exists device_id text not null default '';
alter table public.meeting_participants
  add column if not exists device_info text not null default '';

alter table public.attendance
  add column if not exists device_id text not null default '';
alter table public.attendance
  add column if not exists device_info text not null default '';

alter table public.join_requests
  add column if not exists device_id text not null default '';
alter table public.join_requests
  add column if not exists device_info text not null default '';

create index if not exists idx_meeting_participants_active_name
  on public.meeting_participants (meeting_id, lower(btrim(student_name)))
  where status in ('approved', 'joined');

-- 3. Ensure Realtime includes active_sessions & meeting_audit_logs (for instant Admin sharing alerts)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.active_sessions;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.meeting_audit_logs;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- 4. Helper: resolve locked "FirstName Surname" strictly from public.profiles
create or replace function public.get_verified_profile_full_name(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_first text := '';
  v_surname text := '';
  v_email text := '';
  v_role text := 'student';
  v_full text := '';
  v_complete boolean := false;
begin
  select
    btrim(coalesce(p.first_name, '')),
    btrim(coalesce(p.surname, '')),
    lower(btrim(coalesce(p.email, ''))),
    lower(btrim(coalesce(p.role, 'student')))
  into v_first, v_surname, v_email, v_role
  from public.profiles p
  where p.id = p_user_id
  limit 1;

  v_full := btrim(concat_ws(' ', nullif(v_first, ''), nullif(v_surname, '')));
  v_complete := (v_first <> '' and v_surname <> '');

  return jsonb_build_object(
    'first_name', v_first,
    'surname', v_surname,
    'full_name', v_full,
    'email', v_email,
    'role', v_role,
    'complete', v_complete
  );
end;
$$;

grant execute on function public.get_verified_profile_full_name(uuid) to authenticated;

-- 5. Single-device 60-minute session claim RPC (logs Admin alert on second-device attempt)
create or replace function public.claim_active_session(
  p_device_id text,
  p_device_info text default '',
  p_meeting_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_dev text := left(btrim(coalesce(p_device_id, '')), 120);
  v_info text := left(btrim(coalesce(p_device_info, '')), 180);
  v_prof jsonb;
  v_name text;
  v_email text;
  v_existing record;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'blocked', false, 'message', 'Please sign in again.');
  end if;

  if v_dev = '' then
    return jsonb_build_object('ok', false, 'blocked', false, 'message', 'Missing device identifier.');
  end if;

  -- Admins bypass single-device lock so Super Admin can manage classes from multiple tabs/devices
  if public.is_meeting_admin() then
    return jsonb_build_object('ok', true, 'blocked', false, 'is_admin', true);
  end if;

  v_prof := public.get_verified_profile_full_name(v_uid);
  v_name := coalesce(nullif(v_prof->>'full_name', ''), nullif(split_part(coalesce(v_prof->>'email', ''), '@', 1), ''), 'Student');
  v_email := coalesce(v_prof->>'email', '');

  select * into v_existing
  from public.active_sessions
  where user_id = v_uid
  for update;

  if found
     and v_existing.device_id <> v_dev
     and v_existing.last_active > (now() - interval '60 minutes') then
    -- Log Admin alert immediately (shows inside Live Meeting Room & Security Alerts)
    insert into public.meeting_audit_logs (
      meeting_id,
      actor_id,
      actor_role,
      actor_name,
      action,
      target_user_id,
      details
    )
    values (
      coalesce(p_meeting_id, v_existing.meeting_id),
      v_uid,
      'student',
      v_name,
      'account_sharing_detected',
      v_uid,
      jsonb_build_object(
        'display_name', v_name,
        'active_device_id', left(v_existing.device_id, 24),
        'attempted_device_id', left(v_dev, 24),
        'active_device_info', v_existing.device_info,
        'attempted_device_info', v_info,
        'alert', v_name || ' - Possible account sharing detected - Second device login attempt'
      )
    );

    return jsonb_build_object(
      'ok', false,
      'blocked', true,
      'active_meeting_id', v_existing.meeting_id,
      'message', 'This account is already in use on another device. Please logout from other device first.'
    );
  end if;

  insert into public.active_sessions (
    user_id,
    device_id,
    device_info,
    student_name,
    student_email,
    meeting_id,
    last_active,
    created_at
  )
  values (
    v_uid,
    v_dev,
    v_info,
    v_name,
    v_email,
    p_meeting_id,
    now(),
    now()
  )
  on conflict (user_id) do update
  set device_id = excluded.device_id,
      device_info = excluded.device_info,
      student_name = excluded.student_name,
      student_email = excluded.student_email,
      meeting_id = coalesce(excluded.meeting_id, public.active_sessions.meeting_id),
      last_active = now();

  return jsonb_build_object('ok', true, 'blocked', false);
end;
$$;

grant execute on function public.claim_active_session(text, text, uuid) to authenticated;

-- 6. Heartbeat active session (keeps 60-minute window alive for the owning device only)
create or replace function public.heartbeat_active_session(
  p_device_id text,
  p_meeting_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_dev text := left(btrim(coalesce(p_device_id, '')), 120);
  v_rows integer := 0;
begin
  if v_uid is null or v_dev = '' then
    return jsonb_build_object('ok', false);
  end if;

  if public.is_meeting_admin() then
    return jsonb_build_object('ok', true);
  end if;

  update public.active_sessions
  set last_active = now(),
      meeting_id = coalesce(p_meeting_id, meeting_id)
  where user_id = v_uid
    and device_id = v_dev;

  get diagnostics v_rows = row_count;
  return jsonb_build_object('ok', v_rows > 0);
end;
$$;

grant execute on function public.heartbeat_active_session(text, uuid) to authenticated;

-- 7. Release active session on logout
create or replace function public.release_active_session(
  p_device_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_dev text := nullif(left(btrim(coalesce(p_device_id, '')), 120), '');
begin
  if v_uid is null then
    return jsonb_build_object('ok', false);
  end if;

  if v_dev is not null then
    delete from public.active_sessions
    where user_id = v_uid and device_id = v_dev;
  else
    delete from public.active_sessions
    where user_id = v_uid;
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.release_active_session(text) to authenticated;

-- 8. Clear active sessions attached to a meeting when Admin ends the meeting
create or replace function public.clear_meeting_active_sessions(p_meeting_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer := 0;
begin
  if not public.is_meeting_host(p_meeting_id) then
    return jsonb_build_object('ok', false, 'error', 'Admin access required.');
  end if;

  delete from public.active_sessions
  where meeting_id = p_meeting_id;

  get diagnostics v_deleted = row_count;
  return jsonb_build_object('ok', true, 'cleared', v_deleted);
end;
$$;

grant execute on function public.clear_meeting_active_sessions(uuid) to authenticated;

-- 9. Duplicate participant check RPC (no PII leaked to students)
create or replace function public.check_duplicate_meeting_participant(
  p_meeting_id uuid,
  p_display_name text,
  p_device_id text default ''
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_norm_name text := lower(btrim(coalesce(p_display_name, '')));
  v_dev text := left(btrim(coalesce(p_device_id, '')), 120);
  v_same_user_other_dev boolean := false;
  v_same_name_other_user boolean := false;
begin
  if v_uid is null then
    return jsonb_build_object('duplicate', false);
  end if;

  select exists (
    select 1 from public.meeting_participants mp
    where mp.meeting_id = p_meeting_id
      and mp.user_id = v_uid
      and mp.status in ('approved', 'joined')
      and mp.device_id <> ''
      and v_dev <> ''
      and mp.device_id <> v_dev
  ) into v_same_user_other_dev;

  if v_same_user_other_dev then
    return jsonb_build_object(
      'duplicate', true,
      'reason', 'second_device',
      'message', 'This account is already in use on another device. Please logout from other device first.'
    );
  end if;

  if v_norm_name <> '' then
    select exists (
      select 1 from public.meeting_participants mp
      where mp.meeting_id = p_meeting_id
        and mp.user_id <> v_uid
        and mp.status in ('approved', 'joined')
        and lower(btrim(mp.student_name)) = v_norm_name
    ) into v_same_name_other_user;

    if v_same_name_other_user then
      return jsonb_build_object(
        'duplicate', true,
        'reason', 'display_name',
        'message', 'A participant with name ''' || btrim(p_display_name) || ''' is already in this meeting. Duplicate entry not allowed.'
      );
    end if;
  end if;

  return jsonb_build_object('duplicate', false);
end;
$$;

grant execute on function public.check_duplicate_meeting_participant(uuid, text, text) to authenticated;

-- 10. Lock student_name on join_requests & meeting_participants to verified Profile "FirstName Surname"
create or replace function public.trg_guard_join_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prof jsonb;
  v_locked_name text;
begin
  if auth.uid() is null or public.is_meeting_host(new.meeting_id) then
    if tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('accepted', 'rejected') then
      new.decided_by := coalesce(new.decided_by, auth.uid());
      new.decided_at := coalesce(new.decided_at, now());
    end if;
    new.updated_at := now();
    return new;
  end if;

  v_prof := public.get_verified_profile_full_name(auth.uid());
  v_locked_name := btrim(coalesce(v_prof->>'full_name', ''));

  if tg_op = 'INSERT' then
    if new.student_id <> auth.uid() then
      raise exception 'Students may only submit their own join request';
    end if;
    if v_locked_name <> '' then
      new.student_name := v_locked_name;
    end if;
    new.student_email := coalesce(nullif(v_prof->>'email', ''), new.student_email);
    new.status := 'pending';
    new.decided_by := null;
    new.decided_at := null;
    new.created_at := now();
    new.updated_at := now();
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.student_id <> auth.uid() or new.student_id <> auth.uid() then
      raise exception 'Access denied';
    end if;
    if new.status is distinct from old.status and new.status not in ('pending', 'superseded') then
      raise exception 'Only Admin can accept or decline join requests';
    end if;
    if v_locked_name <> '' then
      new.student_name := v_locked_name;
    end if;
    new.decided_by := null;
    new.decided_at := null;
    new.updated_at := now();
    return new;
  end if;

  return new;
end;
$$;

-- 11. Upgrade submit_student_join_request() with profile-name lock, single-device lock & duplicate check
drop function if exists public.submit_student_join_request(uuid, text, text);
create or replace function public.submit_student_join_request(
  p_meeting_id uuid,
  p_student_name text default 'Student',
  p_student_email text default '',
  p_device_id text default '',
  p_device_info text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_status text;
  v_count integer;
  v_new_id uuid;
  v_created_at timestamptz;
  v_prof jsonb;
  v_locked_name text;
  v_safe_email text;
  v_dev text := left(btrim(coalesce(p_device_id, '')), 120);
  v_info text := left(btrim(coalesce(p_device_info, '')), 180);
  v_session_res jsonb;
  v_dup_res jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'status', 'unauthenticated', 'message', 'Please sign in again.');
  end if;

  if not public.is_meeting_active_student() and not public.is_meeting_admin() then
    return jsonb_build_object('ok', false, 'status', 'unauthorized', 'message', 'Student account is not active.');
  end if;

  select m.status into v_status
  from public.meetings m
  where m.id = p_meeting_id;

  if v_status is distinct from 'live' then
    return jsonb_build_object('ok', false, 'status', 'not_live', 'message', 'This meeting is not live right now.');
  end if;

  -- Strictly load locked "FirstName Surname" from public.profiles (ignores client-provided name!)
  v_prof := public.get_verified_profile_full_name(v_uid);
  v_locked_name := btrim(coalesce(v_prof->>'full_name', ''));
  v_safe_email := left(lower(btrim(coalesce(nullif(v_prof->>'email', ''), p_student_email, ''))), 160);

  if not public.is_meeting_admin() and coalesce((v_prof->>'complete')::boolean, false) = false then
    return jsonb_build_object(
      'ok', false,
      'status', 'profile_incomplete',
      'message', 'Please complete your profile (First Name and Surname) before joining a meeting.'
    );
  end if;

  if v_locked_name = '' then
    v_locked_name := left(btrim(coalesce(nullif(p_student_name, ''), 'Student')), 120);
  end if;

  -- Enforce single-device 60-minute session lock for students
  if not public.is_meeting_admin() and v_dev <> '' then
    v_session_res := public.claim_active_session(v_dev, v_info, p_meeting_id);
    if coalesce((v_session_res->>'blocked')::boolean, false) = true then
      return jsonb_build_object(
        'ok', false,
        'status', 'second_device',
        'message', 'This account is already in use on another device. Please logout from other device first.'
      );
    end if;
  end if;

  -- Enforce NO duplicate display_name or user_id from another device inside the same meeting
  v_dup_res := public.check_duplicate_meeting_participant(p_meeting_id, v_locked_name, v_dev);
  if coalesce((v_dup_res->>'duplicate')::boolean, false) = true then
    insert into public.meeting_audit_logs (
      meeting_id,
      actor_id,
      actor_role,
      actor_name,
      action,
      target_user_id,
      details
    )
    values (
      p_meeting_id,
      v_uid,
      'student',
      v_locked_name,
      case when (v_dup_res->>'reason') = 'second_device' then 'account_sharing_detected' else 'duplicate_entry_blocked' end,
      v_uid,
      jsonb_build_object(
        'display_name', v_locked_name,
        'reason', v_dup_res->>'reason',
        'attempted_device_info', v_info,
        'alert', case
          when (v_dup_res->>'reason') = 'second_device'
            then v_locked_name || ' - Possible account sharing detected - Second device login attempt'
          else 'Duplicate entry blocked for ' || v_locked_name
        end
      )
    );

    return jsonb_build_object(
      'ok', false,
      'status', case when (v_dup_res->>'reason') = 'second_device' then 'second_device' else 'duplicate' end,
      'message', v_dup_res->>'message'
    );
  end if;

  -- Enforce hard 150 participant cap (including Admin + Students)
  v_count := public.get_meeting_participant_count(p_meeting_id);
  if v_count >= 150 and not exists (
    select 1 from public.meeting_participants mp
    where mp.meeting_id = p_meeting_id
      and mp.user_id = v_uid
      and mp.status in ('approved', 'joined')
  ) then
    return jsonb_build_object(
      'ok', false,
      'status', 'full',
      'participant_count', v_count,
      'message', 'Meeting is full - 150 participants limit reached'
    );
  end if;

  -- Clear / supersede ALL previous pending or rejected rows so a brand-new Realtime INSERT reaches Admin
  update public.join_requests
  set status = 'superseded',
      updated_at = now()
  where meeting_id = p_meeting_id
    and student_id = v_uid
    and status in ('pending', 'rejected');

  -- Insert brand-new pending join request with locked profile name & device info
  insert into public.join_requests (
    meeting_id,
    student_id,
    student_name,
    student_email,
    device_id,
    device_info,
    status,
    created_at,
    updated_at
  )
  values (
    p_meeting_id,
    v_uid,
    v_locked_name,
    v_safe_email,
    v_dev,
    v_info,
    'pending',
    now(),
    now()
  )
  returning id, created_at into v_new_id, v_created_at;

  -- Reset meeting_participants row back to 'lobby' with locked profile name & device info
  insert into public.meeting_participants (
    meeting_id,
    user_id,
    student_name,
    student_email,
    device_id,
    device_info,
    status,
    mic_muted,
    video_off,
    can_speak,
    requested_at,
    updated_at
  )
  values (
    p_meeting_id,
    v_uid,
    v_locked_name,
    v_safe_email,
    v_dev,
    v_info,
    'lobby',
    true,
    false,
    false,
    now(),
    now()
  )
  on conflict (meeting_id, user_id) do update
  set status = case
        when public.meeting_participants.status in ('approved', 'joined') then public.meeting_participants.status
        else 'lobby'
      end,
      student_name = v_locked_name,
      student_email = v_safe_email,
      device_id = case when v_dev <> '' then v_dev else public.meeting_participants.device_id end,
      device_info = case when v_info <> '' then v_info else public.meeting_participants.device_info end,
      requested_at = now(),
      updated_at = now();

  return jsonb_build_object(
    'ok', true,
    'id', v_new_id,
    'status', 'pending',
    'display_name', v_locked_name,
    'participant_count', v_count,
    'created_at', v_created_at
  );
end;
$$;

grant execute on function public.submit_student_join_request(uuid, text, text, text, text) to authenticated;

commit;
