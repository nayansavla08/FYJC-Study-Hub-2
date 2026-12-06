-- Migration 020: Support chunked 720p+ video parts (.part000, .part001, ...) in Storage RLS
-- Ensures approved students can stream multi-part published classroom videos while keeping blocked/unapproved users denied.

begin;

drop policy if exists "Admins and approved students read classroom media" on storage.objects;
create policy "Admins and approved students read classroom media"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'google-classroom-videos'
    and (
      public.is_admin()
      or (
        public.is_approved_student()
        and (
          exists (
            select 1
            from public.google_classroom_items g
            where g.is_published = true
              and (
                g.file_path = name
                or g.thumbnail_path = name
                or (
                  g.file_path like '%.gcmanifest.json'
                  and name like replace(g.file_path, '.gcmanifest.json', '') || '.part%'
                )
              )
          )
        )
      )
    )
  );

commit;

notify pgrst, 'reload schema';
