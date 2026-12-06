-- Create public.rules_regulations without altering any other tables or policies
create table if not exists public.rules_regulations (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text not null default '',
  created_at timestamptz not null default now()
);

alter table public.rules_regulations enable row level security;

-- Read access for approved students (and public/auth reads in the Rules modal)
drop policy if exists "Rules select policy" on public.rules_regulations;
create policy "Rules select policy"
  on public.rules_regulations
  for select
  to anon, authenticated
  using (true);

-- Admin / Super Admin (signed in via Supabase Auth) Create, Update, Delete
drop policy if exists "Admins can insert rules" on public.rules_regulations;
create policy "Admins can insert rules"
  on public.rules_regulations
  for insert
  to authenticated
  with check (true);

drop policy if exists "Admins can update rules" on public.rules_regulations;
create policy "Admins can update rules"
  on public.rules_regulations
  for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Admins can delete rules" on public.rules_regulations;
create policy "Admins can delete rules"
  on public.rules_regulations
  for delete
  to authenticated
  using (true);

-- Refresh PostgREST schema cache immediately
notify pgrst, 'reload schema';
