-- Migration 055: Mathematics "YouTube Channel" Tab & Admin-Managed Channels
-- Safe, Additive & Idempotent
-- Tab is kept HIDDEN from students by default until Admin explicitly shows it.
-- Only Admin / Super Admin can add, edit, delete, or hide/show channels.
-- Approved, non-blocked students can only read visible channels (and UI never displays raw URL).

begin;

-- 1. Table for YouTube Channels (scoped per subject, used for Mathematics)
create table if not exists public.subject_youtube_channels (
  id uuid primary key default gen_random_uuid(),
  subject_id text not null default 'mathematics',
  channel_name text not null,
  channel_url text not null,
  is_visible boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_subject_youtube_channels_subject
  on public.subject_youtube_channels (subject_id, sort_order asc, created_at asc);

alter table public.subject_youtube_channels enable row level security;

revoke all on table public.subject_youtube_channels from public, anon;
grant select, insert, update, delete on table public.subject_youtube_channels to authenticated;

-- Admin / Super Admin full CRUD rights
drop policy if exists "Admins manage subject_youtube_channels" on public.subject_youtube_channels;
create policy "Admins manage subject_youtube_channels"
  on public.subject_youtube_channels
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Approved, non-blocked students can read only visible channels
drop policy if exists "Approved students read visible subject_youtube_channels" on public.subject_youtube_channels;
create policy "Approved students read visible subject_youtube_channels"
  on public.subject_youtube_channels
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

-- 2. Keep "YouTube Channel" tab HIDDEN from students by default in subject_tabs for Mathematics
do $$
begin
  if to_regclass('public.subject_tabs') is not null then
    insert into public.subject_tabs (subject_id, tab_id, label, is_custom, sort_order, is_visible, is_deleted)
    values ('mathematics', 'youtube_channel', 'YouTube Channel', false, 5, false, false)
    on conflict (subject_id, tab_id) do nothing;
  end if;
end $$;

-- 3. Enable Supabase Realtime for live updates
do $$
begin
  alter publication supabase_realtime add table public.subject_youtube_channels;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

commit;

notify pgrst, 'reload schema';
