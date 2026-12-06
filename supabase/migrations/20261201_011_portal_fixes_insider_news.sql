-- Portal Fixes & Live Insider News Migration
-- Safe & idempotent on live Supabase projects.
-- Reversible via 20261201_011_portal_fixes_insider_news.rollback.sql
--
-- Covers:
--   1. Public Storage Bucket 'fyfc-files' (+ 'papers' compatibility) with Public URL read & Admin-only write/delete
--   2. public.insider_news live table (title, content, is_deleted, created_by, created_at) + RLS
--   3. display_title + storage_bucket columns on evs_project_items, examination_timetables, exam_portions
--   4. Ensure approved announcement creation & realtime sync for insider_news

begin;

-- ============================================================================
-- 1. STORAGE BUCKET ('fyfc-files' PUBLIC + 'papers' BACKWARD COMPATIBILITY)
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('fyfc-files', 'fyfc-files', true)
on conflict (id) do update
  set public = true;

insert into storage.buckets (id, name, public)
values ('papers', 'papers', true)
on conflict (id) do update
  set public = true;

drop policy if exists "Public read fyfc-files and papers" on storage.objects;
create policy "Public read fyfc-files and papers"
  on storage.objects
  for select
  to public
  using (bucket_id in ('fyfc-files', 'papers'));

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

-- ============================================================================
-- 2. INSIDER NEWS LIVE TABLE & RLS (SOFT DELETE + ADMIN PUBLISH)
-- ============================================================================
create table if not exists public.insider_news (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  content text not null default '',
  is_deleted boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.insider_news
  add column if not exists title text not null default '',
  add column if not exists content text not null default '',
  add column if not exists is_deleted boolean not null default false,
  add column if not exists created_by uuid references auth.users(id) on delete set null,
  add column if not exists created_at timestamptz not null default now();

-- Preserve any legacy text stored in subtitle/description/body if content is blank
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'insider_news' and column_name = 'subtitle'
  ) then
    execute 'update public.insider_news set content = coalesce(nullif(trim(content), ''''), subtitle, '''') where trim(coalesce(content, '''')) = ''''';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'insider_news' and column_name = 'description'
  ) then
    execute 'update public.insider_news set content = coalesce(nullif(trim(content), ''''), description, '''') where trim(coalesce(content, '''')) = ''''';
  end if;
end $$;

alter table public.insider_news enable row level security;
revoke all on table public.insider_news from public, anon;
grant select, insert, update, delete on table public.insider_news to authenticated;

drop policy if exists "Admins manage insider news" on public.insider_news;
create policy "Admins manage insider news"
  on public.insider_news
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Completed approved students view insider news" on public.insider_news;
create policy "Completed approved students view insider news"
  on public.insider_news
  for select
  to authenticated
  using (
    public.is_admin()
    or (
      coalesce(is_deleted, false) = false
      and exists (
        select 1
        from public.profiles p
        where p.id = auth.uid()
          and lower(trim(coalesce(p.role, ''))) = 'student'
          and lower(trim(coalesce(p.approval_status, ''))) = 'approved'
      )
    )
  );

-- ============================================================================
-- 3. DISPLAY_TITLE & STORAGE_BUCKET FOR DOCUMENT TABLES
-- ============================================================================
alter table public.evs_project_items
  add column if not exists display_title text,
  add column if not exists storage_bucket text not null default 'papers';

update public.evs_project_items
set display_title = regexp_replace(coalesce(nullif(trim(display_title), ''), title, ''), '\.pdf$', '', 'i')
where display_title is null or trim(display_title) = '';

alter table public.examination_timetables
  add column if not exists display_title text,
  add column if not exists storage_bucket text not null default 'papers';

update public.examination_timetables
set display_title = regexp_replace(coalesce(nullif(trim(display_title), ''), title, ''), '\.pdf$', '', 'i')
where display_title is null or trim(display_title) = '';

alter table public.exam_portions
  add column if not exists display_title text,
  add column if not exists storage_bucket text not null default 'papers';

update public.exam_portions
set display_title = regexp_replace(coalesce(nullif(trim(display_title), ''), title, ''), '\.pdf$', '', 'i')
where display_title is null or trim(display_title) = '';

-- ============================================================================
-- 4. REALTIME PUBLICATION FOR INSIDER NEWS
-- ============================================================================
do $$
begin
  alter publication supabase_realtime add table public.insider_news;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

commit;

notify pgrst, 'reload schema';
