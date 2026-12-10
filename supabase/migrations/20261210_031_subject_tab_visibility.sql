-- Migration 031: Subject Tabs & Sub-Tabs Hide/Unhide Visibility (is_visible)
-- Applies to ALL subjects (Economics, OCM, SP, Book Keeping, Mathematics, English, IT, PE, EVS, Custom Subjects)
-- Hide = is_visible = false (data safely preserved, hidden from Students immediately)
-- Unhide = is_visible = true (restores visibility for Students with all existing data intact)
-- Safe & Idempotent.

begin;

-- ============================================================================
-- 1. SUBJECT TABS TABLE WITH is_visible COLUMN
-- ============================================================================
create table if not exists public.subject_tabs (
  id uuid primary key default gen_random_uuid(),
  subject_id text not null,
  tab_id text not null,
  label text not null,
  is_custom boolean not null default false,
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  is_deleted boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (subject_id, tab_id)
);

alter table public.subject_tabs
  add column if not exists is_visible boolean not null default true,
  add column if not exists is_deleted boolean not null default false,
  add column if not exists is_custom boolean not null default false,
  add column if not exists sort_order integer not null default 0,
  add column if not exists updated_by uuid references auth.users(id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists subject_tabs_visibility_idx
  on public.subject_tabs (subject_id, is_visible, is_deleted, sort_order);

alter table public.subject_tabs enable row level security;
revoke all on table public.subject_tabs from public, anon;
grant select, insert, update, delete on table public.subject_tabs to authenticated;

drop policy if exists "Admins manage subject_tabs" on public.subject_tabs;
create policy "Admins manage subject_tabs"
  on public.subject_tabs
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Approved students view visible subject_tabs" on public.subject_tabs;
create policy "Approved students view visible subject_tabs"
  on public.subject_tabs
  for select
  to authenticated
  using (
    public.is_admin()
    or (
      is_visible = true
      and is_deleted = false
      and public.is_approved_student()
    )
  );

-- ============================================================================
-- 2. SUBJECT SUB-TABS TABLE WITH is_visible COLUMN
-- ============================================================================
create table if not exists public.subject_sub_tabs (
  id uuid primary key default gen_random_uuid(),
  subject_id text not null,
  parent_tab_id text not null default 'pyq',
  sub_tab_id text not null,
  label text not null,
  is_built_in boolean not null default false,
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (subject_id, parent_tab_id, sub_tab_id)
);

alter table public.subject_sub_tabs
  add column if not exists is_visible boolean not null default true,
  add column if not exists is_built_in boolean not null default false,
  add column if not exists sort_order integer not null default 0,
  add column if not exists updated_by uuid references auth.users(id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists subject_sub_tabs_visibility_idx
  on public.subject_sub_tabs (subject_id, parent_tab_id, is_visible, sort_order);

alter table public.subject_sub_tabs enable row level security;
revoke all on table public.subject_sub_tabs from public, anon;
grant select, insert, update, delete on table public.subject_sub_tabs to authenticated;

drop policy if exists "Admins manage subject_sub_tabs" on public.subject_sub_tabs;
create policy "Admins manage subject_sub_tabs"
  on public.subject_sub_tabs
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Approved students view visible subject_sub_tabs" on public.subject_sub_tabs;
create policy "Approved students view visible subject_sub_tabs"
  on public.subject_sub_tabs
  for select
  to authenticated
  using (
    public.is_admin()
    or (
      is_visible = true
      and public.is_approved_student()
    )
  );

-- ============================================================================
-- 3. GOOGLE CLASSROOM SUB-TAB VISIBILITY COLUMNS (NOTES & VIDEOS)
-- ============================================================================
do $$
begin
  if to_regclass('public.google_classroom_tab_settings') is not null then
    alter table public.google_classroom_tab_settings
      add column if not exists notes_tab_visible boolean not null default true,
      add column if not exists videos_tab_visible boolean not null default true;
  end if;
end $$;

-- ============================================================================
-- 4. ENABLE SUPABASE REALTIME FOR TAB VISIBILITY TABLES
-- ============================================================================
do $$
declare
  v_rt_table text;
  v_rt_tables text[] := array[
    'subject_tabs',
    'subject_sub_tabs'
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
