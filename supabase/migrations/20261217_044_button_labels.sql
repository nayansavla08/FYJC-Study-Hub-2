-- Migration 044: Admin Global Button Name Editing System (public.button_labels)
-- Safe, Additive & Idempotent
-- Allows Admin / Super Admin to customize any button label across EVS, all subjects,
-- PDF cards, tests, results, and dashboard navigation with live Supabase Realtime sync.

begin;

-- 1. Create public.button_labels table
create table if not exists public.button_labels (
  button_id text primary key,
  section text not null default 'General',
  pdf_id text,
  button_name text not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint button_labels_button_id_nonempty check (length(btrim(button_id)) between 1 and 240),
  constraint button_labels_section_nonempty check (length(btrim(section)) between 1 and 120),
  constraint button_labels_name_nonempty check (length(btrim(button_name)) between 1 and 80)
);

create index if not exists idx_button_labels_section_pdf
  on public.button_labels (section, pdf_id);

-- 2. Auto-maintain updated_at and updated_by on insert/update
create or replace function public.touch_button_labels_metadata()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  new.button_id := btrim(new.button_id);
  new.section := coalesce(nullif(btrim(new.section), ''), 'General');
  new.pdf_id := nullif(btrim(coalesce(new.pdf_id, '')), '');
  new.button_name := regexp_replace(btrim(new.button_name), '\s+', ' ', 'g');
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_touch_button_labels_metadata on public.button_labels;
create trigger trg_touch_button_labels_metadata
  before insert or update on public.button_labels
  for each row
  execute function public.touch_button_labels_metadata();

-- 3. Strict Row Level Security (Admins manage; active Students can read)
alter table public.button_labels enable row level security;

revoke all on table public.button_labels from public, anon;
grant select, insert, update, delete on table public.button_labels to authenticated;

drop policy if exists "Authenticated active users read button labels" on public.button_labels;
create policy "Authenticated active users read button labels"
  on public.button_labels
  for select
  to authenticated
  using (
    public.is_admin()
    or (
      auth.uid() is not null
      and not exists (
        select 1
        from public.profiles p
        where p.id = auth.uid()
          and coalesce(p.is_blocked, false) = true
      )
    )
  );

drop policy if exists "Admins insert button labels" on public.button_labels;
create policy "Admins insert button labels"
  on public.button_labels
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Admins update button labels" on public.button_labels;
create policy "Admins update button labels"
  on public.button_labels
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins delete button labels" on public.button_labels;
create policy "Admins delete button labels"
  on public.button_labels
  for delete
  to authenticated
  using (public.is_admin());

-- 4. Enable Supabase Realtime so all connected students see updates instantly
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'button_labels'
     ) then
    alter publication supabase_realtime add table public.button_labels;
  end if;
exception
  when insufficient_privilege or undefined_object or duplicate_object then
    null;
end $$;

commit;

notify pgrst, 'reload schema';
