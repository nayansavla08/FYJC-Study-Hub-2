-- Migration 056: Mathematics YouTube Channel Information Section & Custom Button Label
-- Safe, Additive & Idempotent
-- Adds customizable button_label on subject_youtube_channels (default 'Click Here')
-- Adds subject_youtube_info table for Admin-managed Information boxes (Add, Edit, Delete, Hide/Show, Move Up/Down)

begin;

-- 1. Add custom button_label column to subject_youtube_channels (defaults to 'Click Here')
do $$
begin
  if to_regclass('public.subject_youtube_channels') is not null then
    alter table public.subject_youtube_channels
      add column if not exists button_label text not null default 'Click Here';
  end if;
end $$;

-- 2. Information boxes table for YouTube Channel tab
create table if not exists public.subject_youtube_info (
  id uuid primary key default gen_random_uuid(),
  subject_id text not null default 'mathematics',
  content text not null,
  is_visible boolean not null default true,
  placement text not null default 'top' check (placement in ('top', 'bottom')),
  sort_order integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_subject_youtube_info_subject
  on public.subject_youtube_info (subject_id, placement, sort_order asc, created_at asc);

alter table public.subject_youtube_info enable row level security;

revoke all on table public.subject_youtube_info from public, anon;
grant select, insert, update, delete on table public.subject_youtube_info to authenticated;

-- Admin / Super Admin full CRUD rights
drop policy if exists "Admins manage subject_youtube_info" on public.subject_youtube_info;
create policy "Admins manage subject_youtube_info"
  on public.subject_youtube_info
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Approved, non-blocked students can read only visible Information boxes
drop policy if exists "Approved students read visible subject_youtube_info" on public.subject_youtube_info;
create policy "Approved students read visible subject_youtube_info"
  on public.subject_youtube_info
  for select
  to authenticated
  using (
    public.is_admin()
    or (
      is_visible = true
      and auth.uid() is not null
      and public.is_approved_student()
      and not exists (
        select 1
        from public.profiles p
        where p.id = auth.uid()
          and coalesce(p.is_blocked, false) = true
      )
    )
  );

-- 3. Enable Supabase Realtime for live updates
do $$
begin
  alter publication supabase_realtime add table public.subject_youtube_info;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

commit;

notify pgrst, 'reload schema';
