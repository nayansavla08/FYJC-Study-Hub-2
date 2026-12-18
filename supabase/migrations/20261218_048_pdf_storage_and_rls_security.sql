-- Migration 048: Complete Private Storage Bucket Lock-Down & Strict PDF Access RLS
-- Ensures EVERY study-material, PDF, video, and audio bucket is PRIVATE (public = false)
-- and accessible ONLY to authenticated Admins or Approved Active Students via signed/streamed access.
-- Safe, Additive & Idempotent (Does NOT delete or modify any uploaded files).

begin;

-- ============================================================================
-- 1. FORCE ALL PORTAL & LEGACY STORAGE BUCKETS TO PRIVATE (public = false)
--    So direct unauthenticated /public/ URLs never open or download in any browser.
-- ============================================================================
do $$
declare
  v_bucket text;
  v_all_buckets text[] := array[
    'fyfc-files',
    'papers',
    'google-classroom-videos',
    'subject-pdfs',
    'study-materials',
    'pdfs',
    'fyjc-study-hub',
    'files',
    'public',
    'dashboard-audio',
    'subject-audio'
  ];
begin
  -- Lock down any already-existing matching buckets
  update storage.buckets
  set public = false,
      file_size_limit = greatest(coalesce(file_size_limit, 0), 157286400)
  where id = any(v_all_buckets);

  -- Also ensure primary buckets exist privately if missing
  foreach v_bucket in array array['fyfc-files', 'papers', 'google-classroom-videos'] loop
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (v_bucket, v_bucket, false, 157286400, null)
    on conflict (id) do update
      set public = false,
          file_size_limit = greatest(coalesce(storage.buckets.file_size_limit, 0), 157286400),
          allowed_mime_types = null;
  end loop;
end $$;

-- ============================================================================
-- 2. ALIGN is_approved_student() WITH PORTAL APPROVAL & LICENSE RULES
--    (Requires authenticated student + approved + not blocked + not deactivated/awaiting)
-- ============================================================================
create or replace function public.is_approved_student()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select
    auth.uid() is not null
    and exists (
      select 1
      from public.profiles p
      where (
        p.id = auth.uid()
        or (
          coalesce(auth.jwt() ->> 'email', '') <> ''
          and lower(p.email) = lower(auth.jwt() ->> 'email')
        )
      )
        and lower(trim(coalesce(p.role, ''))) = 'student'
        and lower(trim(coalesce(p.approval_status, ''))) = 'approved'
        and coalesce(p.is_blocked, false) = false
        and lower(trim(coalesce(p.license_status, ''))) not in ('deactivated', 'awaiting')
    );
$$;

revoke all on function public.is_approved_student() from public, anon;
grant execute on function public.is_approved_student() to authenticated;

-- ============================================================================
-- 3. DROP ANY PERMISSIVE / ANON / PUBLIC POLICIES ON STORAGE OBJECTS & BUCKETS
-- ============================================================================
do $$
declare
  pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and (
        'public' = any(roles)
        or 'anon' = any(roles)
        or lower(policyname) like '%public%'
        or lower(policyname) like '%anon%'
      )
  loop
    execute format('drop policy if exists %I on storage.objects', pol.policyname);
  end loop;
end $$;

-- ============================================================================
-- 4. ENFORCE STRICT AUTHENTICATED-ONLY READ & ADMIN-ONLY WRITE ON STUDY BUCKETS
-- ============================================================================
drop policy if exists "Approved students and admins read files" on storage.objects;
drop policy if exists "Approved students and admins read all study buckets" on storage.objects;
create policy "Approved students and admins read all study buckets"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id in (
      'fyfc-files',
      'papers',
      'subject-pdfs',
      'study-materials',
      'pdfs',
      'fyjc-study-hub',
      'files',
      'public'
    )
    and (
      public.is_admin()
      or (
        public.is_approved_student()
        and coalesce(name, '') not like 'config/admin_audit_logs%'
      )
    )
  );

drop policy if exists "Admins upload fyfc-files" on storage.objects;
drop policy if exists "Admins upload study buckets" on storage.objects;
create policy "Admins upload study buckets"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id in (
      'fyfc-files',
      'papers',
      'subject-pdfs',
      'study-materials',
      'pdfs',
      'fyjc-study-hub',
      'files',
      'public'
    )
    and public.is_admin()
  );

drop policy if exists "Admins update fyfc-files" on storage.objects;
drop policy if exists "Admins update study buckets" on storage.objects;
create policy "Admins update study buckets"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id in (
      'fyfc-files',
      'papers',
      'subject-pdfs',
      'study-materials',
      'pdfs',
      'fyjc-study-hub',
      'files',
      'public'
    )
    and public.is_admin()
  )
  with check (
    bucket_id in (
      'fyfc-files',
      'papers',
      'subject-pdfs',
      'study-materials',
      'pdfs',
      'fyjc-study-hub',
      'files',
      'public'
    )
    and public.is_admin()
  );

drop policy if exists "Admins delete fyfc-files" on storage.objects;
drop policy if exists "Admins delete study buckets" on storage.objects;
create policy "Admins delete study buckets"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id in (
      'fyfc-files',
      'papers',
      'subject-pdfs',
      'study-materials',
      'pdfs',
      'fyjc-study-hub',
      'files',
      'public'
    )
    and public.is_admin()
  );

-- Restrict storage.buckets listing to authenticated users only (admins/active students)
drop policy if exists "Admins and approved students view bucket metadata" on storage.buckets;
create policy "Admins and approved students view bucket metadata"
  on storage.buckets
  for select
  to authenticated
  using (public.is_admin() or public.is_approved_student());

commit;

notify pgrst, 'reload schema';
