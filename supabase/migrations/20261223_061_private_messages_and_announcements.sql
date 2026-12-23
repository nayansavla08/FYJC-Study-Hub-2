-- Migration 061: Private Student-to-Admin Messages & Broadcast Announcements
-- Safe, Additive & Idempotent
--
-- Creates:
--   1. public.private_messages (meeting_id, sender_id, receiver_id, message, timestamp, ...)
--      - Students can ONLY send private queries to Admin / Host (never public to other students)
--      - Students can ONLY read their own messages, Admin replies addressed to them, and Admin Announcements
--      - Admin / Host can read ALL private queries, reply privately to any specific student, and send Announcements
--   2. Helper RPC public.get_meeting_host_id(p_meeting_id)
--   3. Guard trigger enforcing locked verified Profile name, anti-spoofing, and chat_disabled checks
--   4. Strict RLS policies + Supabase Realtime publication

begin;

create table if not exists public.private_messages (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid null references auth.users(id) on delete cascade,
  sender_name text not null default 'Student',
  sender_role text not null default 'student' check (sender_role in ('admin', 'super_admin', 'student')),
  is_announcement boolean not null default false,
  message text not null check (char_length(btrim(message)) between 1 and 1000),
  is_deleted boolean not null default false,
  timestamp timestamptz not null default now()
);

create index if not exists idx_private_messages_meeting_ts
  on public.private_messages (meeting_id, timestamp asc);

create index if not exists idx_private_messages_thread
  on public.private_messages (meeting_id, sender_id, receiver_id, timestamp asc);

create index if not exists idx_private_messages_announcements
  on public.private_messages (meeting_id, is_announcement, timestamp asc)
  where is_announcement = true;

alter table public.private_messages enable row level security;

-- Helper: return the host/admin user ID for a meeting without exposing profiles
create or replace function public.get_meeting_host_id(p_meeting_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_host uuid;
begin
  select m.created_by into v_host
  from public.meetings m
  where m.id = p_meeting_id
  limit 1;

  if v_host is not null then
    return v_host;
  end if;

  select p.id into v_host
  from public.profiles p
  where lower(replace(btrim(coalesce(p.role, '')), ' ', '_')) in ('super_admin', 'superadmin', 'admin')
  order by case when lower(replace(btrim(coalesce(p.role, '')), ' ', '_')) in ('super_admin', 'superadmin') then 0 else 1 end
  limit 1;

  return v_host;
end;
$$;

grant execute on function public.get_meeting_host_id(uuid) to authenticated;

-- Guard trigger: enforce identity, locked display name, and privacy invariants
create or replace function public.trg_guard_private_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_host boolean := false;
  v_prof jsonb;
  v_locked_name text;
  v_chat_disabled boolean := false;
  v_host_id uuid;
begin
  if v_uid is null then
    return new;
  end if;

  v_is_host := public.is_meeting_host(new.meeting_id);

  if tg_op = 'INSERT' then
    new.sender_id := v_uid;
    new.message := btrim(coalesce(new.message, ''));
    new.timestamp := coalesce(new.timestamp, now());
    new.is_deleted := false;

    if new.message = '' then
      raise exception 'Message cannot be empty';
    end if;

    -- Fetch verified profile name
    select jsonb_build_object(
      'full_name', btrim(concat_ws(' ', nullif(btrim(coalesce(p.first_name, '')), ''), nullif(btrim(coalesce(p.surname, '')), ''))),
      'role', lower(replace(btrim(coalesce(p.role, 'student')), ' ', '_'))
    )
    into v_prof
    from public.profiles p
    where p.id = v_uid
    limit 1;

    v_locked_name := btrim(coalesce(v_prof->>'full_name', ''));

    if v_is_host then
      new.sender_role := case
        when (v_prof->>'role') in ('super_admin', 'superadmin') then 'super_admin'
        else 'admin'
      end;
      if v_locked_name <> '' then
        new.sender_name := v_locked_name;
      end if;
      -- Announcements have receiver_id = null; private replies keep receiver_id = studentId
      if new.is_announcement then
        new.receiver_id := null;
      elsif new.receiver_id is null then
        new.is_announcement := true;
      end if;
      return new;
    end if;

    -- Student path: check chat_disabled on meeting
    select coalesce(m.chat_disabled, false) into v_chat_disabled
    from public.meetings m
    where m.id = new.meeting_id;

    if v_chat_disabled then
      raise exception 'Chat is currently disabled by Admin';
    end if;

    -- Force Student message to be PRIVATE to Admin / Host ONLY
    new.sender_role := 'student';
    new.is_announcement := false;
    if v_locked_name <> '' then
      new.sender_name := v_locked_name;
    end if;

    v_host_id := public.get_meeting_host_id(new.meeting_id);
    new.receiver_id := v_host_id;

    return new;
  end if;

  if tg_op = 'UPDATE' then
    if not v_is_host then
      raise exception 'Only Admin can modify messages';
    end if;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_private_message_biu on public.private_messages;
create trigger trg_guard_private_message_biu
  before insert or update on public.private_messages
  for each row execute function public.trg_guard_private_message();

-- Strict RLS Policies (Student NEVER sees another Student's private messages)
drop policy if exists "Admin full access private_messages" on public.private_messages;
create policy "Admin full access private_messages"
  on public.private_messages for all to authenticated
  using (public.is_meeting_host(meeting_id))
  with check (public.is_meeting_host(meeting_id));

drop policy if exists "Students read own private thread and announcements" on public.private_messages;
create policy "Students read own private thread and announcements"
  on public.private_messages for select to authenticated
  using (
    is_deleted = false
    and (
      is_announcement = true
      or sender_id = auth.uid()
      or receiver_id = auth.uid()
    )
  );

drop policy if exists "Students send private message to host" on public.private_messages;
create policy "Students send private message to host"
  on public.private_messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and is_announcement = false
    and exists (
      select 1 from public.meetings m
      where m.id = meeting_id
        and m.status = 'live'
        and coalesce(m.chat_disabled, false) = false
    )
    and (
      exists (
        select 1 from public.meeting_participants mp
        where mp.meeting_id = meeting_id
          and mp.user_id = auth.uid()
          and mp.status in ('approved', 'joined')
      )
      or exists (
        select 1 from public.join_requests jr
        where jr.meeting_id = meeting_id
          and jr.student_id = auth.uid()
          and jr.status = 'accepted'
      )
    )
  );

-- Ensure Realtime streams private_messages instantly
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.private_messages;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

commit;
