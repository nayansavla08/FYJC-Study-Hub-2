-- Create public.rules_regulations table with columns: id, title, description, created_at
create table if not exists public.rules_regulations (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);

-- Safely add any missing columns if public.rules_regulations already exists
alter table public.rules_regulations
  add column if not exists title text not null default '',
  add column if not exists description text not null default '',
  add column if not exists created_at timestamptz not null default now();

alter table public.rules_regulations enable row level security;

-- Approved Students can only View; Admin / Super Admin can View all
drop policy if exists "Approved students and admins can read rules" on public.rules_regulations;
create policy "Approved students and admins can read rules"
  on public.rules_regulations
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

-- Only Admin / Super Admin can Add, Edit, Delete rules
drop policy if exists "Admins can insert rules" on public.rules_regulations;
create policy "Admins can insert rules"
  on public.rules_regulations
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

drop policy if exists "Admins can update rules" on public.rules_regulations;
create policy "Admins can update rules"
  on public.rules_regulations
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

drop policy if exists "Admins can delete rules" on public.rules_regulations;
create policy "Admins can delete rules"
  on public.rules_regulations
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

-- Reload PostgREST schema cache immediately
notify pgrst, 'reload schema';
