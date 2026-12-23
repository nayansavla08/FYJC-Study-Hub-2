-- Migration 058: Real-Time Meeting Join Requests & Admin Approval Flow
-- Safe, Additive & Idempotent
--
-- Creates public.join_requests with Supabase Realtime enabled so:
--   - Students insert their own pending join request & read ONLY their own row
--   - Admins / meeting creators read, accept, or reject all requests for a meeting
--   - LiveKit tokens are only minted AFTER status = 'accepted'

begin;

-- Ensure helper functions are up to date (safe if run standalone)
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

-- Helper: true when caller is Admin OR creator of the meeting
create or replace function public.is_meeting_host(p_meeting_id uuid)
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
      from public.meetings m
      where m.id = p_meeting_id
        and m.created_by = auth.uid()
    );
$$;

-- 1. join_requests table
create table if not exists public.join_requests (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  student_name text not null default 'Student',
  student_email text not null default '',
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (meeting_id, student_id)
);

create index if not exists idx_join_requests_meeting_status
  on public.join_requests (meeting_id, status, created_at asc);

create index if not exists idx_join_requests_student
  on public.join_requests (student_id, meeting_id);

-- 2. Trigger: prevent students from self-accepting, changing another user's row, or bypassing rejection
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
    if old.status = 'rejected' then
      raise exception 'Admin declined your request';
    end if;
    if new.status is distinct from old.status and new.status <> 'pending' then
      raise exception 'Only Admin can accept or reject join requests';
    end if;
    new.decided_by := old.decided_by;
    new.decided_at := old.decided_at;
    new.updated_at := now();
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists guard_join_request_trg on public.join_requests;
create trigger guard_join_request_trg
  before insert or update on public.join_requests
  for each row execute function public.trg_guard_join_request();

-- 3. Row Level Security (RLS)
alter table public.join_requests enable row level security;

drop policy if exists "Hosts manage join_requests" on public.join_requests;
create policy "Hosts manage join_requests"
  on public.join_requests for all to authenticated
  using (public.is_meeting_host(meeting_id))
  with check (public.is_meeting_host(meeting_id));

drop policy if exists "Students read own join_requests" on public.join_requests;
create policy "Students read own join_requests"
  on public.join_requests for select to authenticated
  using (student_id = auth.uid());

drop policy if exists "Students insert own join_request" on public.join_requests;
create policy "Students insert own join_request"
  on public.join_requests for insert to authenticated
  with check (
    student_id = auth.uid()
    and status = 'pending'
    and exists (
      select 1
      from public.meetings m
      where m.id = meeting_id
        and m.status = 'live'
    )
    and public.is_meeting_active_student()
  );

drop policy if exists "Students refresh own pending join_request" on public.join_requests;
create policy "Students refresh own pending join_request"
  on public.join_requests for update to authenticated
  using (student_id = auth.uid() and status in ('pending', 'accepted'))
  with check (student_id = auth.uid() and status in ('pending', 'accepted'));

-- 4. Enable Supabase Realtime publication for public.join_requests
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'join_requests'
    ) then
      alter publication supabase_realtime add table public.join_requests;
    end if;
  end if;
end $$;

commit;
