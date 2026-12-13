-- Migration 039: Per-Subject "Audio Message" Tab, Private Streaming Storage & RLS
-- Safe, Additive & Idempotent
-- Covers all subjects: Book Keeping, Economics, OCM, Secretarial Practice, Mathematics,
-- English, Information Technology, Physical Education, EVS Project (and any custom subjects).
-- Tab is kept HIDDEN from students by default until Admin publishes/unhides it.

begin;

-- 1. Dedicated private table for per-subject Audio Messages
create table if not exists public.subject_audio_messages (
  id uuid primary key default gen_random_uuid(),
  subject_id text not null,
  title text not null,
  description text not null default '',
  is_sample_trial boolean not null default false,
  is_published boolean not null default true,
  is_hidden boolean not null default false,
  file_name text not null default '',
  mime_type text not null default 'audio/wav',
  file_size bigint not null default 0,
  duration_seconds numeric not null default 0,
  storage_bucket text not null default '',
  storage_path text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_subject_audio_messages_subject
  on public.subject_audio_messages (subject_id, created_at desc);

grant select, insert, update, delete on table public.subject_audio_messages to authenticated;

alter table public.subject_audio_messages enable row level security;

-- Students can ONLY read published, non-hidden audios (and must not be blocked)
drop policy if exists "Admins and active students read published subject audio" on public.subject_audio_messages;
create policy "Admins and active students read published subject audio"
  on public.subject_audio_messages
  for select
  to authenticated
  using (
    public.is_admin()
    or (
      is_published = true
      and is_hidden = false
      and auth.uid() is not null
      and not exists (
        select 1
        from public.profiles p
        where p.id = auth.uid()
          and coalesce(p.is_blocked, false) = true
      )
    )
  );

-- Only Admin / Super Admin can upload, edit, publish/unpublish, hide/show, or delete
drop policy if exists "Admins manage subject audio messages" on public.subject_audio_messages;
create policy "Admins manage subject audio messages"
  on public.subject_audio_messages
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 2. Dedicated private storage bucket for Subject Audio Messages (never public URLs)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('subject-audio', 'subject-audio', false, 52428800, null)
on conflict (id) do update
  set public = false,
      file_size_limit = 52428800,
      allowed_mime_types = null;

drop policy if exists "Admins and active students stream published subject audio" on storage.objects;
create policy "Admins and active students stream published subject audio"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'subject-audio'
    and (
      public.is_admin()
      or (
        auth.uid() is not null
        and not exists (
          select 1
          from public.profiles p
          where p.id = auth.uid()
            and coalesce(p.is_blocked, false) = true
        )
        and exists (
          select 1
          from public.subject_audio_messages sam
          where sam.storage_path = name
            and sam.is_published = true
            and sam.is_hidden = false
        )
      )
    )
  );

drop policy if exists "Admins upload subject audio" on storage.objects;
create policy "Admins upload subject audio"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'subject-audio'
    and public.is_admin()
  );

drop policy if exists "Admins update subject audio" on storage.objects;
create policy "Admins update subject audio"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'subject-audio'
    and public.is_admin()
  )
  with check (
    bucket_id = 'subject-audio'
    and public.is_admin()
  );

drop policy if exists "Admins delete subject audio" on storage.objects;
create policy "Admins delete subject audio"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'subject-audio'
    and public.is_admin()
  );

-- Allow authenticated non-blocked students to stream subject-audio/* if stored in fallback buckets
drop policy if exists "Authenticated non-blocked users read subject-audio fallback" on storage.objects;
create policy "Authenticated non-blocked users read subject-audio fallback"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id in ('dashboard-audio', 'fyfc-files', 'papers')
    and coalesce(name, '') like 'subject-audio/%'
    and (
      public.is_admin()
      or (
        auth.uid() is not null
        and not exists (
          select 1
          from public.profiles p
          where p.id = auth.uid()
            and coalesce(p.is_blocked, false) = true
        )
      )
    )
  );

-- 3. Seed 1 default Sample Trial Audio per subject (published for testing when Admin opens tab;
--    tab itself stays HIDDEN from students until Admin unhides it)
insert into public.subject_audio_messages (
  subject_id,
  title,
  description,
  is_sample_trial,
  is_published,
  is_hidden,
  file_name,
  mime_type,
  file_size,
  duration_seconds
)
select
  s.subject_id,
  s.subject_label || ' - Sample Trial Audio',
  'Built-in crystal-clear sample audio for testing playback, seek bar, volume control, and cross-device quality on mobile and laptop.',
  true,
  true,
  false,
  s.subject_id || '-sample-trial.wav',
  'audio/wav',
  0,
  7.2
from (
  values
    ('book-keeping', 'Book Keeping'),
    ('economics', 'Economics'),
    ('ocm', 'OCM'),
    ('sp', 'Secretarial Practice'),
    ('english', 'English'),
    ('it', 'Information Technology'),
    ('physical-education', 'Physical Education'),
    ('evs-project', 'EVS Project'),
    ('mathematics', 'Mathematics')
) as s(subject_id, subject_label)
where not exists (
  select 1
  from public.subject_audio_messages existing
  where existing.subject_id = s.subject_id
);

-- 4. Keep "Audio Message" tab HIDDEN from students by default in subject_tabs (idempotent)
do $$
begin
  if to_regclass('public.subject_tabs') is not null then
    insert into public.subject_tabs (subject_id, tab_id, label, is_custom, sort_order, is_visible, is_deleted)
    values
      ('book-keeping', 'audio_message', 'Audio Message', false, 10, false, false),
      ('economics', 'audio_message', 'Audio Message', false, 10, false, false),
      ('ocm', 'audio_message', 'Audio Message', false, 10, false, false),
      ('sp', 'audio_message', 'Audio Message', false, 10, false, false),
      ('english', 'audio_message', 'Audio Message', false, 10, false, false),
      ('it', 'audio_message', 'Audio Message', false, 10, false, false),
      ('physical-education', 'audio_message', 'Audio Message', false, 10, false, false),
      ('evs-project', 'audio_message', 'Audio Message', false, 10, false, false),
      ('mathematics', 'audio_message', 'Audio Message', false, 10, false, false)
    on conflict (subject_id, tab_id) do nothing;
  end if;
end $$;

-- 5. Register subject_audio_messages in Supabase Realtime
do $$
begin
  alter publication supabase_realtime add table public.subject_audio_messages;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

commit;

notify pgrst, 'reload schema';
