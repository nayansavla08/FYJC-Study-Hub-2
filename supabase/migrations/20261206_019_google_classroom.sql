-- Migration 019: Google Classroom Notes & Videos per Subject
-- Covers: Book Keeping, English, Mathematics, IT (and supports admin tab customization)
-- Enforces strict Admin vs Student RBAC, Published-only student visibility, and Private Storage streaming.

begin;

-- ============================================================================
-- 1. GOOGLE CLASSROOM SUB-TAB SETTINGS (EDITABLE SUB-TAB NAMES PER SUBJECT)
-- ============================================================================
create table if not exists public.google_classroom_tab_settings (
  subject_id text primary key,
  notes_tab_label text not null default 'Google Classroom Notes',
  videos_tab_label text not null default 'Google Classroom Videos',
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.google_classroom_tab_settings enable row level security;
revoke all on table public.google_classroom_tab_settings from public, anon;
grant select, insert, update, delete on table public.google_classroom_tab_settings to authenticated;

drop policy if exists "Admins manage classroom tab settings" on public.google_classroom_tab_settings;
create policy "Admins manage classroom tab settings"
  on public.google_classroom_tab_settings
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Approved students view classroom tab settings" on public.google_classroom_tab_settings;
create policy "Approved students view classroom tab settings"
  on public.google_classroom_tab_settings
  for select
  to authenticated
  using (public.is_admin() or public.is_approved_student());

-- ============================================================================
-- 2. GOOGLE CLASSROOM ITEMS (NOTES PDFs & STREAMING VIDEOS)
-- ============================================================================
create table if not exists public.google_classroom_items (
  id uuid primary key default gen_random_uuid(),
  subject_id text not null,
  item_type text not null check (item_type in ('note', 'video')),
  title text not null,
  related_topic text not null default '',
  file_path text not null,
  file_name text not null,
  storage_bucket text not null default 'fyfc-files',
  thumbnail_path text,
  mime_type text not null default '',
  file_size bigint not null default 0,
  is_published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists google_classroom_items_subject_type_idx
  on public.google_classroom_items (subject_id, item_type, is_published, created_at desc);

alter table public.google_classroom_items enable row level security;
revoke all on table public.google_classroom_items from public, anon;
grant select, insert, update, delete on table public.google_classroom_items to authenticated;

drop policy if exists "Admins manage classroom items" on public.google_classroom_items;
create policy "Admins manage classroom items"
  on public.google_classroom_items
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Approved students view published classroom items" on public.google_classroom_items;
create policy "Approved students view published classroom items"
  on public.google_classroom_items
  for select
  to authenticated
  using (
    public.is_admin()
    or (
      is_published = true
      and public.is_approved_student()
    )
  );

-- ============================================================================
-- 3. DEDICATED PRIVATE STORAGE BUCKET FOR HIGH-RES CLASSROOM VIDEOS & MEDIA
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('google-classroom-videos', 'google-classroom-videos', false)
on conflict (id) do update
  set public = false;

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

drop policy if exists "Admins upload classroom media" on storage.objects;
create policy "Admins upload classroom media"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'google-classroom-videos'
    and public.is_admin()
  );

drop policy if exists "Admins update classroom media" on storage.objects;
create policy "Admins update classroom media"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'google-classroom-videos'
    and public.is_admin()
  )
  with check (
    bucket_id = 'google-classroom-videos'
    and public.is_admin()
  );

drop policy if exists "Admins delete classroom media" on storage.objects;
create policy "Admins delete classroom media"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'google-classroom-videos'
    and public.is_admin()
  );

-- ============================================================================
-- 4. REGISTER GOOGLE CLASSROOM TABLES IN SUPABASE REALTIME
-- ============================================================================
do $$
declare
  v_rt_table text;
  v_rt_tables text[] := array[
    'google_classroom_tab_settings',
    'google_classroom_items'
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
