-- Rollback for 20261201_011_portal_fixes_insider_news.sql
begin;

drop policy if exists "Public read fyfc-files and papers" on storage.objects;
drop policy if exists "Admins upload fyfc-files" on storage.objects;
drop policy if exists "Admins update fyfc-files" on storage.objects;
drop policy if exists "Admins delete fyfc-files" on storage.objects;

drop policy if exists "Admins manage insider news" on public.insider_news;

alter table public.evs_project_items
  drop column if exists display_title,
  drop column if exists storage_bucket;

alter table public.examination_timetables
  drop column if exists display_title,
  drop column if exists storage_bucket;

alter table public.exam_portions
  drop column if exists display_title,
  drop column if exists storage_bucket;

commit;

notify pgrst, 'reload schema';
