-- Migration 024: Enforce Storage & PDF Resource RLS (Students = Read Only, Admin = Full Access)
-- Supports Admin-only PDF compression & safe in-place overwrite (upsert) on existing file paths.

begin;

-- Ensure private storage buckets exist and stay private
insert into storage.buckets (id, name, public)
values ('fyfc-files', 'fyfc-files', false)
on conflict (id) do update
  set public = false;

insert into storage.buckets (id, name, public)
values ('papers', 'papers', false)
on conflict (id) do update
  set public = false;

-- Storage Objects RLS: Approved students = Read Only, Admins = Full Access (INSERT / UPDATE / DELETE)
drop policy if exists "Approved students and admins read files" on storage.objects;
create policy "Approved students and admins read files"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id in ('fyfc-files', 'papers')
    and (
      public.is_admin()
      or (
        public.is_approved_student()
        and coalesce(name, '') not like 'config/admin_audit_logs%'
      )
    )
  );

drop policy if exists "Admins upload fyfc-files" on storage.objects;
create policy "Admins upload fyfc-files"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id in ('fyfc-files', 'papers')
    and public.is_admin()
  );

drop policy if exists "Admins update fyfc-files" on storage.objects;
create policy "Admins update fyfc-files"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id in ('fyfc-files', 'papers')
    and public.is_admin()
  )
  with check (
    bucket_id in ('fyfc-files', 'papers')
    and public.is_admin()
  );

drop policy if exists "Admins delete fyfc-files" on storage.objects;
create policy "Admins delete fyfc-files"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id in ('fyfc-files', 'papers')
    and public.is_admin()
  );

commit;

notify pgrst, 'reload schema';
