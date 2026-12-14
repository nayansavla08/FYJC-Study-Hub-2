-- Migration 041: Repair & Verify Storage Buckets, PDF Access RLS & Approved Student Storage Permissions
-- Safe, Additive & Idempotent (Does NOT alter, delete, or overwrite any existing PDFs or content)

begin;

-- ============================================================================
-- 1. ENSURE STORAGE BUCKETS EXIST WITH ADEQUATE SIZE LIMIT & UNRESTRICTED MIME
--    (Prevents storage 400/413/415 issues on legacy or large EVS/PE PDFs)
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fyfc-files', 'fyfc-files', false, 157286400, null)
on conflict (id) do update
  set public = false,
      file_size_limit = greatest(coalesce(storage.buckets.file_size_limit, 0), 157286400),
      allowed_mime_types = null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('papers', 'papers', false, 157286400, null)
on conflict (id) do update
  set public = false,
      file_size_limit = greatest(coalesce(storage.buckets.file_size_limit, 0), 157286400),
      allowed_mime_types = null;

-- ============================================================================
-- 2. RECONCILE APPROVED STUDENTS SO RLS STORAGE READ NEVER DENIES ACTIVE USERS
-- ============================================================================
update public.profiles
set license_status = 'activated',
    license_validity = coalesce(license_validity, date '2027-04-10'),
    updated_at = now()
where lower(trim(coalesce(role, ''))) = 'student'
  and lower(trim(coalesce(approval_status, ''))) = 'approved'
  and coalesce(is_blocked, false) = false
  and lower(trim(coalesce(license_status, ''))) in ('', 'awaiting');

-- Ensure is_approved_student() is executable by authenticated users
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
        and lower(trim(coalesce(p.license_status, 'awaiting'))) = 'activated'
    );
$$;

revoke all on function public.is_approved_student() from public, anon;
grant execute on function public.is_approved_student() to authenticated;

-- ============================================================================
-- 3. STORAGE.OBJECTS RLS POLICIES FOR EVS, P.E., EXAM PORTIONS & PAPERS
-- ============================================================================
drop policy if exists "Public read fyfc-files and papers" on storage.objects;
drop policy if exists "Approved students and admins read papers" on storage.objects;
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
drop policy if exists "Admins upload papers" on storage.objects;
create policy "Admins upload fyfc-files"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id in ('fyfc-files', 'papers')
    and public.is_admin()
  );

drop policy if exists "Admins update fyfc-files" on storage.objects;
drop policy if exists "Admins update papers" on storage.objects;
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
drop policy if exists "Admins delete papers" on storage.objects;
create policy "Admins delete fyfc-files"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id in ('fyfc-files', 'papers')
    and public.is_admin()
  );

-- ============================================================================
-- 4. ENSURE EVS PROJECT & EXAM PORTIONS (PE / PYQ / PORTION) READ ACCESS
-- ============================================================================
alter table if exists public.evs_project_items
  add column if not exists storage_bucket text default 'fyfc-files';

alter table if exists public.exam_portions
  add column if not exists storage_bucket text default 'fyfc-files';

do $$
begin
  if to_regclass('public.evs_project_items') is not null then
    execute 'alter table public.evs_project_items enable row level security';
    execute 'revoke all on table public.evs_project_items from public, anon';
    execute 'grant select, insert, update, delete on table public.evs_project_items to authenticated';
    execute 'drop policy if exists "Approved students view EVS project" on public.evs_project_items';
    execute 'create policy "Approved students view EVS project" on public.evs_project_items for select to authenticated using (public.is_admin() or public.is_approved_student())';
  end if;

  if to_regclass('public.exam_portions') is not null then
    execute 'alter table public.exam_portions enable row level security';
    execute 'revoke all on table public.exam_portions from public, anon';
    execute 'grant select, insert, update, delete on table public.exam_portions to authenticated';
    execute 'drop policy if exists "Approved students view exam portions" on public.exam_portions';
    execute 'create policy "Approved students view exam portions" on public.exam_portions for select to authenticated using (public.is_admin() or public.is_approved_student())';
  end if;
end $$;

commit;

notify pgrst, 'reload schema';
