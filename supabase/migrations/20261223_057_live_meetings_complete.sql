-- Migration 057: Secure In-Website Live Meeting / Conference System for FYJC Study Hub
-- Safe, Additive & Idempotent
--
-- Tables created:
--   1. public.meeting_settings      (Tab name override + student publish/unpublish toggle; hidden by default)
--   2. public.meetings              (Scheduled/Live/Ended meetings created by Admin)
--   3. public.instructions          (Admin-editable meeting instructions; read-only for Students)
--   4. public.meeting_participants  (Lobby / approval / join tokens / live mic & video state)
--   5. public.attendance            (Auto join/leave attendance tracking)
--   6. public.chat_messages         (Sanitized text-only public chat; direct SELECT strictly own or Admin)
--   7. public.raise_hand            (Raise hand queue + Admin allow-to-speak)
--   8. public.recordings            (Private Supabase Storage metadata; Admin publishes selectively)
--   9. public.meeting_audit_logs    (Immutable Admin-only audit trail of every action)
--
-- Note: User identity reuses public.profiles (1:1 with auth.users) and existing public.is_admin()
--       and public.is_approved_student() helper functions.

begin;

-- Ensure required helper exists even if run standalone on a fresh schema
create or replace function public.is_meeting_admin()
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
      and (
        lower(replace(coalesce(p.role, ''), ' ', '_')) in ('admin', 'super_admin', 'superadmin')
        or coalesce((to_jsonb(p)->>'is_admin')::boolean, false) = true
        or coalesce((to_jsonb(p)->>'is_super_admin')::boolean, false) = true
      )
  );
$$;

create or replace function public.is_meeting_active_student()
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
      and lower(coalesce(nullif(btrim(p.role), ''), 'student')) = 'student'
      and coalesce(p.is_blocked, false) = false
      and lower(coalesce(p.license_status, '')) <> 'deactivated'
      and lower(coalesce(p.approval_status, '')) not in ('pending', 'rejected')
      and (
        lower(coalesce(p.approval_status, '')) = 'approved'
        or lower(coalesce(p.license_status, '')) = 'activated'
      )
  );
$$;

-- 1. Meeting Tab Settings (hidden from Students by default, editable Tab Name)
create table if not exists public.meeting_settings (
  id text primary key default 'default',
  tab_name text not null default 'Meeting' check (char_length(btrim(tab_name)) between 1 and 40),
  is_published boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.meeting_settings (id, tab_name, is_published)
values ('default', 'Meeting', false)
on conflict (id) do nothing;

-- 2. Meetings Table
create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  subject text not null default 'General' check (char_length(btrim(subject)) between 1 and 100),
  meeting_date date not null,
  start_time time not null,
  end_time time not null,
  description text not null default '' check (char_length(description) <= 2000),
  status text not null default 'upcoming' check (status in ('upcoming', 'live', 'ended')),
  chat_disabled boolean not null default false,
  is_recording boolean not null default false,
  room_name text not null unique,
  created_by uuid references auth.users(id) on delete set null,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_meetings_schedule
  on public.meetings (meeting_date desc, start_time desc);
create index if not exists idx_meetings_status
  on public.meetings (status);

-- 3. Instructions Table (global or per-meeting)
create table if not exists public.instructions (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid references public.meetings(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  content text not null check (char_length(btrim(content)) between 1 and 5000),
  sort_order integer not null default 0,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_instructions_meeting_order
  on public.instructions (meeting_id, sort_order asc, created_at asc);

-- 4. Meeting Participants (lobby / approval / single-use join token hash)
create table if not exists public.meeting_participants (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  student_name text not null default 'Student',
  student_email text not null default '',
  status text not null default 'lobby' check (status in ('lobby', 'approved', 'rejected', 'joined', 'left', 'kicked')),
  mic_muted boolean not null default true,
  video_off boolean not null default false,
  can_speak boolean not null default false,
  join_token_hash text,
  join_token_expires_at timestamptz,
  join_token_used boolean not null default false,
  requested_at timestamptz not null default now(),
  approved_at timestamptz,
  joined_at timestamptz,
  left_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (meeting_id, user_id)
);

create index if not exists idx_meeting_participants_meeting_status
  on public.meeting_participants (meeting_id, status);
create index if not exists idx_meeting_participants_user
  on public.meeting_participants (user_id, meeting_id);

-- Helper: verify caller is currently approved or joined in a specific meeting
create or replace function public.is_meeting_approved_participant(p_meeting_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_meeting_admin()
    or exists (
      select 1
      from public.meeting_participants mp
      where mp.meeting_id = p_meeting_id
        and mp.user_id = auth.uid()
        and mp.status in ('approved', 'joined')
    );
$$;

-- Trigger: prevent students from bypassing lobby, self-approving, or forging join tokens/can_speak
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
    -- Students cannot alter approval status, speaking permission, or join tokens
    if new.status is distinct from old.status then
      if not (old.status in ('joined', 'approved') and new.status = 'left')
         and not (old.status in ('left') and new.status = 'lobby') then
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
    if new.mic_muted = false and old.can_speak = false and old.mic_muted = true then
      -- Only allow unmuting if server/admin allows speaking or when meeting lets students toggle own mic
      new.mic_muted := false;
    end if;
    new.updated_at := now();
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists guard_meeting_participant_trg on public.meeting_participants;
create trigger guard_meeting_participant_trg
  before insert or update on public.meeting_participants
  for each row execute function public.trg_guard_meeting_participant();

-- 5. Attendance Table
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  student_name text not null default 'Student',
  student_email text not null default '',
  status text not null default 'present' check (status in ('present', 'left', 'removed')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_attendance_meeting
  on public.attendance (meeting_id, joined_at desc);
create index if not exists idx_attendance_user
  on public.attendance (user_id, meeting_id);

-- 6. Chat Messages Table (sanitized plain text only; no attachments)
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  sender_name text not null default 'User',
  sender_role text not null default 'student' check (sender_role in ('admin', 'super_admin', 'student')),
  content text not null check (char_length(btrim(content)) between 1 and 600),
  is_deleted boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_meeting_created
  on public.chat_messages (meeting_id, created_at asc);

-- Secure RPC so approved/joined participants can read sanitized public chat
-- while direct table SELECT remains strictly user_id = auth.uid() OR is_meeting_admin()
create or replace function public.get_meeting_chat_messages(p_meeting_id uuid)
returns table (
  id uuid,
  meeting_id uuid,
  sender_name text,
  sender_role text,
  content text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_meeting_approved_participant(p_meeting_id) then
    raise exception 'Not authorized to view chat for this meeting';
  end if;

  return query
  select cm.id, cm.meeting_id, cm.sender_name, cm.sender_role, cm.content, cm.created_at
  from public.chat_messages cm
  where cm.meeting_id = p_meeting_id
    and cm.is_deleted = false
  order by cm.created_at asc
  limit 200;
end;
$$;

-- 7. Raise Hand Table
create table if not exists public.raise_hand (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  student_name text not null default 'Student',
  status text not null default 'raised' check (status in ('raised', 'allowed', 'lowered')),
  raised_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id) on delete set null,
  unique (meeting_id, user_id)
);

create index if not exists idx_raise_hand_meeting_status
  on public.raise_hand (meeting_id, status, raised_at asc);

-- 8. Recordings Table (private Supabase Storage bucket)
create table if not exists public.recordings (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 180),
  storage_bucket text not null default 'meeting-recordings',
  storage_path text not null,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  file_size_bytes bigint not null default 0 check (file_size_bytes >= 0),
  is_published boolean not null default false,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_recordings_meeting
  on public.recordings (meeting_id, created_at desc);

-- 9. Immutable Meeting Audit Logs (Admin-only)
create table if not exists public.meeting_audit_logs (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid references public.meetings(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  actor_role text not null default 'unknown',
  actor_name text not null default '',
  action text not null check (char_length(btrim(action)) between 1 and 100),
  target_user_id uuid references auth.users(id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_meeting_audit_logs_meeting_time
  on public.meeting_audit_logs (meeting_id, created_at desc);

-- =========================================================================
-- Enable Row Level Security (RLS) on ALL tables & lock down grants
-- =========================================================================
alter table public.meeting_settings enable row level security;
alter table public.meetings enable row level security;
alter table public.instructions enable row level security;
alter table public.meeting_participants enable row level security;
alter table public.attendance enable row level security;
alter table public.chat_messages enable row level security;
alter table public.raise_hand enable row level security;
alter table public.recordings enable row level security;
alter table public.meeting_audit_logs enable row level security;

revoke all on table public.meeting_settings from public, anon;
revoke all on table public.meetings from public, anon;
revoke all on table public.instructions from public, anon;
revoke all on table public.meeting_participants from public, anon;
revoke all on table public.attendance from public, anon;
revoke all on table public.chat_messages from public, anon;
revoke all on table public.raise_hand from public, anon;
revoke all on table public.recordings from public, anon;
revoke all on table public.meeting_audit_logs from public, anon;

grant select, insert, update, delete on table public.meeting_settings to authenticated;
grant select, insert, update, delete on table public.meetings to authenticated;
grant select, insert, update, delete on table public.instructions to authenticated;
grant select, insert, update, delete on table public.meeting_participants to authenticated;
grant select, insert, update, delete on table public.attendance to authenticated;
grant select, insert, update, delete on table public.chat_messages to authenticated;
grant select, insert, update, delete on table public.raise_hand to authenticated;
grant select, insert, update, delete on table public.recordings to authenticated;
grant select, insert on table public.meeting_audit_logs to authenticated;

-- meeting_settings policies
drop policy if exists "Authenticated read meeting_settings" on public.meeting_settings;
create policy "Authenticated read meeting_settings"
  on public.meeting_settings for select to authenticated
  using (true);

drop policy if exists "Admins manage meeting_settings" on public.meeting_settings;
create policy "Admins manage meeting_settings"
  on public.meeting_settings for all to authenticated
  using (public.is_meeting_admin())
  with check (public.is_meeting_admin());

-- meetings policies
drop policy if exists "Admins manage meetings" on public.meetings;
create policy "Admins manage meetings"
  on public.meetings for all to authenticated
  using (public.is_meeting_admin())
  with check (public.is_meeting_admin());

drop policy if exists "Creators update own meetings" on public.meetings;
create policy "Creators update own meetings"
  on public.meetings for update to authenticated
  using (created_by = auth.uid())
  with check (created_by = auth.uid());

drop policy if exists "Students read published meetings" on public.meetings;
create policy "Students read published meetings"
  on public.meetings for select to authenticated
  using (
    public.is_meeting_active_student()
    and exists (
      select 1 from public.meeting_settings ms
      where ms.id = 'default' and ms.is_published = true
    )
  );

-- instructions policies
drop policy if exists "Admins manage instructions" on public.instructions;
create policy "Admins manage instructions"
  on public.instructions for all to authenticated
  using (public.is_meeting_admin())
  with check (public.is_meeting_admin());

drop policy if exists "Students read published instructions" on public.instructions;
create policy "Students read published instructions"
  on public.instructions for select to authenticated
  using (
    public.is_meeting_active_student()
    and exists (
      select 1 from public.meeting_settings ms
      where ms.id = 'default' and ms.is_published = true
    )
  );

-- meeting_participants policies (Student sees ONLY own row; NEVER other students or counts)
drop policy if exists "Admins manage meeting_participants" on public.meeting_participants;
create policy "Admins manage meeting_participants"
  on public.meeting_participants for all to authenticated
  using (public.is_meeting_admin())
  with check (public.is_meeting_admin());

drop policy if exists "Students read own participant row" on public.meeting_participants;
create policy "Students read own participant row"
  on public.meeting_participants for select to authenticated
  using (user_id = auth.uid() and public.is_meeting_active_student());

drop policy if exists "Students insert own lobby request" on public.meeting_participants;
create policy "Students insert own lobby request"
  on public.meeting_participants for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.is_meeting_active_student()
    and status = 'lobby'
    and exists (
      select 1 from public.meetings m
      where m.id = meeting_id and m.status = 'live'
    )
  );

drop policy if exists "Students update own participant media" on public.meeting_participants;
create policy "Students update own participant media"
  on public.meeting_participants for update to authenticated
  using (user_id = auth.uid() and public.is_meeting_active_student())
  with check (user_id = auth.uid() and public.is_meeting_active_student());

-- attendance policies (Student sees ONLY own attendance)
drop policy if exists "Admins manage attendance" on public.attendance;
create policy "Admins manage attendance"
  on public.attendance for all to authenticated
  using (public.is_meeting_admin())
  with check (public.is_meeting_admin());

drop policy if exists "Students read own attendance" on public.attendance;
create policy "Students read own attendance"
  on public.attendance for select to authenticated
  using (user_id = auth.uid() and public.is_meeting_active_student());

-- chat_messages policies (Direct SELECT strictly own row OR Admin; public room chat via RPC)
drop policy if exists "Admins manage chat_messages" on public.chat_messages;
create policy "Admins manage chat_messages"
  on public.chat_messages for all to authenticated
  using (public.is_meeting_admin())
  with check (public.is_meeting_admin());

drop policy if exists "Students read own chat_messages" on public.chat_messages;
create policy "Students read own chat_messages"
  on public.chat_messages for select to authenticated
  using (user_id = auth.uid() and public.is_meeting_active_student());

drop policy if exists "Joined students insert chat_messages" on public.chat_messages;
create policy "Joined students insert chat_messages"
  on public.chat_messages for insert to authenticated
  with check (
    user_id = auth.uid()
    and sender_role = 'student'
    and public.is_meeting_active_student()
    and exists (
      select 1 from public.meeting_participants mp
      join public.meetings m on m.id = mp.meeting_id
      where mp.meeting_id = chat_messages.meeting_id
        and mp.user_id = auth.uid()
        and mp.status in ('approved', 'joined')
        and m.status = 'live'
        and m.chat_disabled = false
    )
  );

-- raise_hand policies (Student manages only own row)
drop policy if exists "Admins manage raise_hand" on public.raise_hand;
create policy "Admins manage raise_hand"
  on public.raise_hand for all to authenticated
  using (public.is_meeting_admin())
  with check (public.is_meeting_admin());

drop policy if exists "Students read own raise_hand" on public.raise_hand;
create policy "Students read own raise_hand"
  on public.raise_hand for select to authenticated
  using (user_id = auth.uid() and public.is_meeting_active_student());

drop policy if exists "Students upsert own raise_hand" on public.raise_hand;
create policy "Students upsert own raise_hand"
  on public.raise_hand for insert to authenticated
  with check (
    user_id = auth.uid()
    and status = 'raised'
    and public.is_meeting_approved_participant(meeting_id)
  );

drop policy if exists "Students update own raise_hand" on public.raise_hand;
create policy "Students update own raise_hand"
  on public.raise_hand for update to authenticated
  using (user_id = auth.uid() and public.is_meeting_approved_participant(meeting_id))
  with check (user_id = auth.uid() and status in ('raised', 'lowered'));

-- recordings policies (Private bucket; students see only metadata of published recordings)
drop policy if exists "Admins manage recordings" on public.recordings;
create policy "Admins manage recordings"
  on public.recordings for all to authenticated
  using (public.is_meeting_admin())
  with check (public.is_meeting_admin());

drop policy if exists "Students read published recordings metadata" on public.recordings;
create policy "Students read published recordings metadata"
  on public.recordings for select to authenticated
  using (
    is_published = true
    and public.is_meeting_active_student()
    and exists (
      select 1 from public.meeting_settings ms
      where ms.id = 'default' and ms.is_published = true
    )
  );

-- meeting_audit_logs policies (Admin reads ALL; authenticated users may append own event via backend)
drop policy if exists "Admins read meeting_audit_logs" on public.meeting_audit_logs;
create policy "Admins read meeting_audit_logs"
  on public.meeting_audit_logs for select to authenticated
  using (public.is_meeting_admin());

drop policy if exists "Authenticated insert meeting_audit_logs" on public.meeting_audit_logs;
create policy "Authenticated insert meeting_audit_logs"
  on public.meeting_audit_logs for insert to authenticated
  with check (
    public.is_meeting_admin()
    or actor_id = auth.uid()
  );

-- =========================================================================
-- Private Storage Bucket: meeting-recordings
-- =========================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'meeting-recordings',
  'meeting-recordings',
  false,
  524288000,
  array['video/webm', 'video/mp4', 'video/x-matroska', 'application/octet-stream']
)
on conflict (id) do update
set public = false;

drop policy if exists "Admins upload meeting recordings" on storage.objects;
create policy "Admins upload meeting recordings"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'meeting-recordings' and public.is_meeting_admin());

drop policy if exists "Admins update meeting recordings" on storage.objects;
create policy "Admins update meeting recordings"
  on storage.objects for update to authenticated
  using (bucket_id = 'meeting-recordings' and public.is_meeting_admin())
  with check (bucket_id = 'meeting-recordings' and public.is_meeting_admin());

drop policy if exists "Admins delete meeting recordings" on storage.objects;
create policy "Admins delete meeting recordings"
  on storage.objects for delete to authenticated
  using (bucket_id = 'meeting-recordings' and public.is_meeting_admin());

drop policy if exists "Admins read meeting recordings" on storage.objects;
create policy "Admins read meeting recordings"
  on storage.objects for select to authenticated
  using (bucket_id = 'meeting-recordings' and public.is_meeting_admin());

-- =========================================================================
-- Enable Supabase Realtime for live lobby, controls, attendance & chat
-- =========================================================================
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'meeting_settings',
    'meetings',
    'instructions',
    'meeting_participants',
    'attendance',
    'chat_messages',
    'raise_hand',
    'recordings'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    exception
      when duplicate_object then null;
      when undefined_object then null;
    end;
  end loop;
end $$;

grant execute on function public.is_meeting_admin() to authenticated;
grant execute on function public.is_meeting_active_student() to authenticated;
grant execute on function public.is_meeting_approved_participant(uuid) to authenticated;
grant execute on function public.get_meeting_chat_messages(uuid) to authenticated;

commit;

notify pgrst, 'reload schema';
