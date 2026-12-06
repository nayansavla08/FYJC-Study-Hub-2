-- Create public.announcements table with columns: id, section_name, message, status, created_at
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  section_name text not null,
  message text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

-- If public.announcements already existed with different columns, add any missing required columns safely
alter table public.announcements
  add column if not exists section_name text not null default '',
  add column if not exists message text not null default '',
  add column if not exists status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  add column if not exists created_at timestamptz not null default now();

alter table public.announcements enable row level security;

-- Approved students can read ONLY approved announcements; Admins/Super Admins can read all
drop policy if exists "Read approved announcements or all for admins" on public.announcements;
create policy "Read approved announcements or all for admins"
  on public.announcements
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and lower(coalesce(p.role, '')) in ('admin', 'super_admin')
    )
    or (
      status = 'approved'
      and exists (
        select 1
        from public.profiles p
        where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
          and lower(coalesce(p.approval_status, '')) = 'approved'
      )
    )
  );

-- Only Admin / Super Admin can insert, update, delete announcements
drop policy if exists "Admins can insert announcements" on public.announcements;
create policy "Admins can insert announcements"
  on public.announcements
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

drop policy if exists "Admins can update announcements" on public.announcements;
create policy "Admins can update announcements"
  on public.announcements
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

drop policy if exists "Admins can delete announcements" on public.announcements;
create policy "Admins can delete announcements"
  on public.announcements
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

notify pgrst, 'reload schema';
