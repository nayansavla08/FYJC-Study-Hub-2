-- 1. Create public.mcq_tests table (and safely add missing columns if table already exists)
create table if not exists public.mcq_tests (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  option_a text not null,
  option_b text not null,
  option_c text not null,
  option_d text not null,
  correct_answer text not null,
  created_at timestamptz not null default now(),
  subject_id text,
  test_group_id text,
  test_title text,
  time_limit_minutes integer
);

alter table public.mcq_tests
  add column if not exists question text not null default '',
  add column if not exists option_a text not null default '',
  add column if not exists option_b text not null default '',
  add column if not exists option_c text not null default '',
  add column if not exists option_d text not null default '',
  add column if not exists correct_answer text not null default 'A',
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists subject_id text,
  add column if not exists test_group_id text,
  add column if not exists test_title text,
  add column if not exists time_limit_minutes integer;

alter table public.mcq_tests enable row level security;

-- Approved students and Admins/Super Admins can read MCQ tests
drop policy if exists "Approved students and admins can read mcq_tests" on public.mcq_tests;
create policy "Approved students and admins can read mcq_tests"
  on public.mcq_tests
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and (
          lower(coalesce(p.role, '')) in ('admin', 'super_admin')
          or lower(coalesce(p.approval_status, '')) = 'approved'
        )
    )
  );

-- Only Admin / Super Admin can insert, update, delete MCQ tests
drop policy if exists "Admins can insert mcq_tests" on public.mcq_tests;
create policy "Admins can insert mcq_tests"
  on public.mcq_tests
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
  );

drop policy if exists "Admins can update mcq_tests" on public.mcq_tests;
create policy "Admins can update mcq_tests"
  on public.mcq_tests
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
  )
  with check (
    exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
  );

drop policy if exists "Admins can delete mcq_tests" on public.mcq_tests;
create policy "Admins can delete mcq_tests"
  on public.mcq_tests
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
  );

-- 2. Create public Storage bucket named "papers" for Previous Year & Sample Papers
insert into storage.buckets (id, name, public)
values ('papers', 'papers', true)
on conflict (id) do update set public = true;

drop policy if exists "Public read access for papers bucket" on storage.objects;
create policy "Public read access for papers bucket"
  on storage.objects
  for select
  to public
  using (bucket_id = 'papers');

drop policy if exists "Admins can upload to papers bucket" on storage.objects;
create policy "Admins can upload to papers bucket"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'papers'
    and exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
  );

drop policy if exists "Admins can update papers bucket" on storage.objects;
create policy "Admins can update papers bucket"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'papers'
    and exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
  )
  with check (
    bucket_id = 'papers'
    and exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
  );

drop policy if exists "Admins can delete from papers bucket" on storage.objects;
create policy "Admins can delete from papers bucket"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'papers'
    and exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
  );

notify pgrst, 'reload schema';
