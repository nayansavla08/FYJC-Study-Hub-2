-- Migration 038: Admin-Controlled Dashboard Audio Clip & Secure Streaming Storage
-- Safe, Additive & Idempotent
-- Supports MP3, WAV, M4A, OGG, AAC, MP4 Audio with Admin-only Upload/Replace/Delete/Hide-Show
-- Students have Read/Stream-only access via authenticated session

begin;

-- 1. Dedicated private storage bucket for Dashboard Audio Clips (never public URLs)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dashboard-audio', 'dashboard-audio', false, 52428800, null)
on conflict (id) do update
  set public = false,
      file_size_limit = 52428800,
      allowed_mime_types = null;

-- 2. Storage Objects RLS for 'dashboard-audio' bucket
--    SELECT: Admins + authenticated non-blocked users (streaming only via authenticated endpoints)
--    INSERT / UPDATE / DELETE: Admin / Super Admin ONLY
drop policy if exists "Authenticated non-blocked users read dashboard audio" on storage.objects;
create policy "Authenticated non-blocked users read dashboard audio"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'dashboard-audio'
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

drop policy if exists "Admins upload dashboard audio" on storage.objects;
create policy "Admins upload dashboard audio"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'dashboard-audio'
    and public.is_admin()
  );

drop policy if exists "Admins update dashboard audio" on storage.objects;
create policy "Admins update dashboard audio"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'dashboard-audio'
    and public.is_admin()
  )
  with check (
    bucket_id = 'dashboard-audio'
    and public.is_admin()
  );

drop policy if exists "Admins delete dashboard audio" on storage.objects;
create policy "Admins delete dashboard audio"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'dashboard-audio'
    and public.is_admin()
  );

-- 3. Also ensure authenticated non-blocked students can stream audio-clip/* if stored in fallback buckets
drop policy if exists "Authenticated non-blocked users read audio-clip fallback" on storage.objects;
create policy "Authenticated non-blocked users read audio-clip fallback"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id in ('fyfc-files', 'papers')
    and coalesce(name, '') like 'audio-clip/%'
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

-- 4. Seed default Sample Demo Audio config in portal_content_blocks idempotently
insert into public.portal_content_blocks (key, payload, updated_at)
values (
  'dashboard_audio_clip',
  jsonb_build_object(
    'sourceType', 'sample',
    'isVisible', true,
    'title', 'Sample Study Demo Audio',
    'fileName', 'sample-demo-audio.wav',
    'mimeType', 'audio/wav',
    'fileSize', 0,
    'storageBucket', '',
    'storagePath', '',
    'version', 'sample-v1',
    'updatedAt', ''
  ),
  now()
)
on conflict (key) do nothing;

-- 5. Ensure portal_content_blocks is part of supabase_realtime for instant student updates
do $$
begin
  alter publication supabase_realtime add table public.portal_content_blocks;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

commit;

notify pgrst, 'reload schema';
