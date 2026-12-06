-- Migration 018: Complete Health, Speed & Security Hardening
-- Safe & Idempotent: Preserves 100% of existing student data, PDFs, marks, tabs, and logs.
-- Covers:
--   1. Lock down Storage buckets ('fyfc-files', 'papers') to PRIVATE (blocked/unapproved users & public URLs denied)
--   2. Enforce is_blocked = false via public.is_approved_student() across ALL content, PDF, and result tables
--   3. Verify RLS & REVOKE anon on ALL public tables without deleting any existing rows
--   4. Add missing performance indexes & ensure Realtime publication stability across live tables

begin;

-- ============================================================================
-- 1. ENSURE CRITICAL PROFILE COLUMNS & PERFORMANCE INDEXES (NON-DESTRUCTIVE)
-- ============================================================================
alter table public.profiles
  add column if not exists is_blocked boolean not null default false,
  add column if not exists blocked_at timestamptz,
  add column if not exists blocked_by uuid references auth.users(id) on delete set null,
  add column if not exists subject_stream text not null default '';

create index if not exists profiles_approval_blocked_idx
  on public.profiles (approval_status, is_blocked);

create index if not exists profiles_email_lower_idx
  on public.profiles (lower(email));

-- ============================================================================
-- 2. ENSURE is_approved_student() ALWAYS BLOCKS REJECTED / PENDING / BLOCKED ACCOUNTS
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
    );
$$;

revoke all on function public.is_approved_student() from public, anon;
grant execute on function public.is_approved_student() to authenticated;

-- ============================================================================
-- 3. LOCK DOWN STORAGE BUCKETS TO PRIVATE (NO PUBLIC/BLOCKED ACCESS VIA URL)
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('fyfc-files', 'fyfc-files', false)
on conflict (id) do update
  set public = false;

insert into storage.buckets (id, name, public)
values ('papers', 'papers', false)
on conflict (id) do update
  set public = false;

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
-- 4. ENFORCE RLS & BLOCKED-STUDENT CHECK ON ALL CONTENT, EXAM & RESULT TABLES
-- ============================================================================
-- 4A. resources (fix policy from phase 2 so blocked students cannot read PDF metadata)
do $$
begin
  if to_regclass('public.resources') is not null then
    execute 'alter table public.resources enable row level security';
    execute 'revoke all on table public.resources from public, anon';
    execute 'grant select, insert, update, delete on table public.resources to authenticated';
    execute 'drop policy if exists "Approved students can view resources" on public.resources';
    execute 'create policy "Approved students can view resources" on public.resources for select to authenticated using (public.is_admin() or public.is_approved_student())';
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'resources' and column_name = 'subject_id'
    ) then
      execute 'create index if not exists resources_subject_id_idx on public.resources (subject_id)';
    elsif exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'resources' and column_name = 'subject'
    ) then
      execute 'create index if not exists resources_subject_idx on public.resources (subject)';
    end if;
  end if;
end $$;

-- 4B. test_results (fix policy so blocked students cannot view results)
do $$
begin
  if to_regclass('public.test_results') is not null then
    execute 'alter table public.test_results enable row level security';
    execute 'revoke all on table public.test_results from public, anon';
    execute 'grant select, insert, update, delete on table public.test_results to authenticated';
    execute 'drop policy if exists "Approved students view own test results" on public.test_results';
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'test_results' and column_name = 'student_id'
    ) then
      execute 'create policy "Approved students view own test results" on public.test_results for select to authenticated using (public.is_admin() or (student_id = auth.uid() and public.is_approved_student()))';
    else
      execute 'create policy "Approved students view own test results" on public.test_results for select to authenticated using (public.is_admin() or public.is_approved_student())';
    end if;
  end if;
end $$;

-- 4C. insider_news (ensure uses public.is_approved_student())
do $$
begin
  if to_regclass('public.insider_news') is not null then
    execute 'alter table public.insider_news enable row level security';
    execute 'revoke all on table public.insider_news from public, anon';
    execute 'grant select, insert, update, delete on table public.insider_news to authenticated';
    execute 'drop policy if exists "Completed approved students view insider news" on public.insider_news';
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'insider_news' and column_name = 'is_deleted'
    ) then
      execute 'create policy "Completed approved students view insider news" on public.insider_news for select to authenticated using (public.is_admin() or (coalesce(is_deleted, false) = false and public.is_approved_student()))';
    else
      execute 'create policy "Completed approved students view insider news" on public.insider_news for select to authenticated using (public.is_admin() or public.is_approved_student())';
    end if;
  end if;
end $$;

-- 4D. Ensure RLS + REVOKE anon + Safe Performance Indexes across all remaining tables
do $$
declare
  v_table text;
  v_tables text[] := array[
    'profiles',
    'admin_audit_logs',
    'announcements',
    'announcement_reads',
    'holidays',
    'rules_regulations',
    'evs_project_items',
    'examination_timetables',
    'exam_portions',
    'content_drafts',
    'student_queries',
    'mcq_tests',
    'mcq_questions',
    'mcq_results',
    'mcq_test_attempts',
    'my_result_records',
    'my_result_subject_rows',
    'student_subject_results',
    'result_admin_instructions',
    'passpulse_marks',
    'student_approval_audit'
  ];
begin
  foreach v_table in array v_tables loop
    if to_regclass('public.' || v_table) is not null then
      execute format('alter table public.%I enable row level security', v_table);
      execute format('revoke all on table public.%I from public, anon', v_table);
    end if;
  end loop;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'announcements' and column_name = 'status'
  ) and exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'announcements' and column_name = 'created_at'
  ) then
    execute 'create index if not exists announcements_status_created_idx on public.announcements (status, created_at desc)';
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'exam_portions' and column_name = 'subject_id'
  ) and exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'exam_portions' and column_name = 'updated_at'
  ) then
    execute 'create index if not exists exam_portions_subject_idx on public.exam_portions (subject_id, updated_at desc)';
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'student_queries' and column_name = 'student_id'
  ) and exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'student_queries' and column_name = 'created_at'
  ) then
    execute 'create index if not exists student_queries_student_idx on public.student_queries (student_id, created_at desc)';
  end if;
end $$;

-- ============================================================================
-- 5. ENSURE REALTIME PUBLICATION STABILITY FOR ALL LIVE TABLES
-- ============================================================================
do $$
declare
  v_rt_table text;
  v_rt_tables text[] := array[
    'profiles',
    'announcements',
    'announcement_reads',
    'holidays',
    'rules_regulations',
    'insider_news',
    'evs_project_items',
    'examination_timetables',
    'exam_portions',
    'resources',
    'content_drafts',
    'student_queries',
    'mcq_tests',
    'mcq_questions',
    'mcq_results',
    'my_result_records',
    'admin_audit_logs'
  ];
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_rt_table in array v_rt_tables loop
      if to_regclass('public.' || v_rt_table) is not null
         and not exists (
           select 1
           from pg_publication_tables
           where pubname = 'supabase_realtime'
             and schemaname = 'public'
             and tablename = v_rt_table
         ) then
        begin
          execute format('alter publication supabase_realtime add table public.%I', v_rt_table);
        exception
          when insufficient_privilege or undefined_object or duplicate_object then
            null;
        end;
      end if;
    end loop;
  end if;
end $$;

commit;

notify pgrst, 'reload schema';
