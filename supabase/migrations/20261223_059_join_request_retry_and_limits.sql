-- Migration 059: Join Request Retry (Decline -> Request Again) + 60-Min Max + 150 Participant Cap
-- Safe, Additive & Idempotent
--
-- Fixes & Adds:
--   1. Removes blocking unique(meeting_id, student_id) on public.join_requests so every retry creates a NEW pending row
--   2. Allows status = 'superseded' so declined/old requests never block future join attempts
--   3. Adds SECURITY DEFINER RPC submit_student_join_request() enforcing 150-participant cap & marking old rows superseded
--   4. Adds SECURITY DEFINER RPC get_meeting_participant_count() returning ONLY the numeric count (no student PII exposed)
--   5. Enforces 60-minute max meeting duration trigger on public.meetings

begin;

-- 1. Allow 'superseded' status and remove unique(meeting_id, student_id) so retries create brand-new rows
do $$
declare
  c_name text;
begin
  -- Drop existing unique constraint on (meeting_id, student_id) if present
  for c_name in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'join_requests'
      and con.contype = 'u'
  loop
    execute format('alter table public.join_requests drop constraint if exists %I', c_name);
  end loop;

  -- Drop existing status check constraint on join_requests so we can include 'superseded'
  for c_name in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'join_requests'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%status%'
  loop
    execute format('alter table public.join_requests drop constraint if exists %I', c_name);
  end loop;
end $$;

alter table public.join_requests
  add constraint join_requests_status_check
  check (status in ('pending', 'accepted', 'rejected', 'superseded'));

create index if not exists idx_join_requests_latest
  on public.join_requests (meeting_id, student_id, created_at desc);

-- 2. Update join_requests guard trigger: students may ALWAYS submit a new pending request after decline
create or replace function public.trg_guard_join_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.is_meeting_host(new.meeting_id) then
    if tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('accepted', 'rejected') then
      new.decided_by := coalesce(new.decided_by, auth.uid());
      new.decided_at := coalesce(new.decided_at, now());
    end if;
    new.updated_at := now();
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.student_id <> auth.uid() then
      raise exception 'Students may only submit their own join request';
    end if;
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
    -- Students may only supersede their own old pending/rejected request or keep it pending;
    -- they can NEVER self-accept or reject.
    if new.status is distinct from old.status and new.status not in ('pending', 'superseded') then
      raise exception 'Only Admin can accept or decline join requests';
    end if;
    new.decided_by := null;
    new.decided_at := null;
    new.updated_at := now();
    return new;
  end if;

  return new;
end;
$$;

-- Update RLS policy so students can mark their old declined/pending request superseded and insert a new pending one
drop policy if exists "Students refresh own pending join_request" on public.join_requests;
drop policy if exists "Students supersede own join_requests" on public.join_requests;
create policy "Students supersede own join_requests"
  on public.join_requests for update to authenticated
  using (student_id = auth.uid() and status in ('pending', 'rejected'))
  with check (student_id = auth.uid() and status in ('pending', 'superseded'));

-- 3. Update meeting_participants guard trigger so declined students can return to 'lobby' on retry
create or replace function public.trg_guard_meeting_participant()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_meeting_admin() or auth.uid() is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.user_id <> auth.uid() then
      raise exception 'Students may only create their own join request';
    end if;
    new.status := 'lobby';
    new.can_speak := false;
    new.join_token_hash := null;
    new.join_token_expires_at := null;
    new.join_token_used := false;
    new.approved_at := null;
    new.joined_at := null;
    new.left_at := null;
    new.updated_at := now();
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.user_id <> auth.uid() then
      raise exception 'Access denied';
    end if;
    if new.status is distinct from old.status then
      if not (old.status in ('joined', 'approved') and new.status = 'left')
         and not (old.status in ('left', 'rejected') and new.status = 'lobby') then
        raise exception 'Students cannot modify approval status directly';
      end if;
    end if;
    if new.can_speak is distinct from old.can_speak then
      raise exception 'Students cannot modify speaking permission';
    end if;
    if new.join_token_hash is distinct from old.join_token_hash
       or new.join_token_expires_at is distinct from old.join_token_expires_at
       or new.join_token_used is distinct from old.join_token_used then
      raise exception 'Students cannot modify join tokens';
    end if;
    new.updated_at := now();
    return new;
  end if;

  return new;
end;
$$;

-- 4. Safe numeric-only participant count RPC (includes 1 Host/Admin + active approved/joined students)
create or replace function public.get_meeting_participant_count(p_meeting_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select (
    1 + coalesce((
      select count(distinct mp.user_id)::integer
      from public.meeting_participants mp
      where mp.meeting_id = p_meeting_id
        and mp.status in ('approved', 'joined')
    ), 0)
  );
$$;

grant execute on function public.get_meeting_participant_count(uuid) to authenticated;

-- 5. Atomic Student Join Request RPC (supersedes old declined/pending rows, checks 150 cap, inserts BRAND NEW pending row)
create or replace function public.submit_student_join_request(
  p_meeting_id uuid,
  p_student_name text default 'Student',
  p_student_email text default ''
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
  v_safe_name text := left(btrim(coalesce(nullif(p_student_name, ''), 'Student')), 120);
  v_safe_email text := left(lower(btrim(coalesce(p_student_email, ''))), 160);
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

  -- Insert brand-new pending join request
  insert into public.join_requests (
    meeting_id,
    student_id,
    student_name,
    student_email,
    status,
    created_at,
    updated_at
  )
  values (
    p_meeting_id,
    v_uid,
    v_safe_name,
    v_safe_email,
    'pending',
    now(),
    now()
  )
  returning id, created_at into v_new_id, v_created_at;

  -- Reset meeting_participants row back to 'lobby' (never leaves stale 'rejected' behind)
  insert into public.meeting_participants (
    meeting_id,
    user_id,
    student_name,
    student_email,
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
    v_safe_name,
    v_safe_email,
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
      student_name = v_safe_name,
      student_email = v_safe_email,
      requested_at = now(),
      updated_at = now();

  return jsonb_build_object(
    'ok', true,
    'id', v_new_id,
    'status', 'pending',
    'participant_count', v_count,
    'created_at', v_created_at
  );
end;
$$;

grant execute on function public.submit_student_join_request(uuid, text, text) to authenticated;

-- 6. Enforce 60-minute max meeting duration at the database level
create or replace function public.trg_enforce_meeting_max_duration()
returns trigger
language plpgsql
as $$
declare
  v_diff interval;
begin
  if new.start_time is not null and new.end_time is not null then
    v_diff := new.end_time - new.start_time;
    if v_diff <= interval '0 seconds' or v_diff > interval '60 minutes' then
      raise exception 'Max meeting time is 60 minutes';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_meeting_max_duration_trg on public.meetings;
create trigger enforce_meeting_max_duration_trg
  before insert or update on public.meetings
  for each row execute function public.trg_enforce_meeting_max_duration();

commit;
