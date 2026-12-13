-- Migration 040: Ensure public.announcements schema, optional columns, attachment metadata, and RLS policies
-- Safe, Additive & Idempotent

begin;

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  section_name text not null default 'Announcement',
  title text,
  message text not null,
  subject_name text,
  target_tab text,
  target_subject_id text,
  attachment_path text,
  attachment_name text,
  attachment_bucket text,
  status text not null default 'approved',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.announcements
  add column if not exists section_name text default 'Announcement',
  add column if not exists title text,
  add column if not exists subject_name text,
  add column if not exists target_tab text,
  add column if not exists target_subject_id text,
  add column if not exists attachment_path text,
  add column if not exists attachment_name text,
  add column if not exists attachment_bucket text,
  add column if not exists status text default 'approved',
  add column if not exists created_by uuid references auth.users(id) on delete set null,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- Ensure optional columns never block inserts with unexpected NOT NULL constraints,
-- and ensure target_subject_id accepts text identifiers or encoded markers.
do $$
declare
  v_col text;
  v_optional_cols text[] := array[
    'title',
    'subject_name',
    'target_tab',
    'target_subject_id',
    'attachment_path',
    'attachment_name',
    'attachment_bucket',
    'created_by'
  ];
  v_con record;
begin
  foreach v_col in array v_optional_cols loop
    if exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'announcements'
        and column_name = v_col
        and is_nullable = 'NO'
    ) then
      execute format('alter table public.announcements alter column %I drop not null', v_col);
    end if;
  end loop;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'announcements'
      and column_name = 'target_subject_id'
      and data_type <> 'text'
  ) then
    alter table public.announcements
      alter column target_subject_id type text using target_subject_id::text;
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'announcements'
      and column_name = 'created_at'
  ) then
    alter table public.announcements alter column created_at set default now();
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'announcements'
      and column_name = 'updated_at'
  ) then
    alter table public.announcements alter column updated_at set default now();
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'announcements'
      and column_name = 'section_name'
  ) then
    alter table public.announcements alter column section_name set default 'Announcement';
  end if;

  -- Drop any restrictive legacy CHECK constraint on section_name
  for v_con in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'announcements'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%section_name%'
  loop
    execute format('alter table public.announcements drop constraint if exists %I', v_con.conname);
  end loop;
end $$;

create index if not exists announcements_status_created_idx
  on public.announcements (status, created_at desc);

alter table public.announcements enable row level security;
revoke all on table public.announcements from public, anon;
grant select, insert, update, delete on table public.announcements to authenticated;

drop policy if exists "Admins manage announcements" on public.announcements;
create policy "Admins manage announcements"
  on public.announcements
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Approved students view approved announcements" on public.announcements;
create policy "Approved students view approved announcements"
  on public.announcements
  for select
  to authenticated
  using (
    lower(trim(coalesce(status, ''))) = 'approved'
    and public.is_approved_student()
  );

do $$
begin
  alter publication supabase_realtime add table public.announcements;
exception
  when duplicate_object then null;
  when undefined_object then null;
  when insufficient_privilege then null;
end $$;

commit;

notify pgrst, 'reload schema';
