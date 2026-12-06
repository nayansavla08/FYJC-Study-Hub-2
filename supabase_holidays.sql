-- Create public.holidays table with columns: date, day, holiday_name, type
create table if not exists public.holidays (
  id uuid primary key default gen_random_uuid(),
  date text not null,
  day text not null,
  holiday_name text not null,
  type text not null check (type in ('Festival', 'National', 'Vacation')),
  created_at timestamptz not null default now()
);

alter table public.holidays enable row level security;

-- Approved students and Admins/Super Admins can read holidays
drop policy if exists "Approved students and admins can read holidays" on public.holidays;
create policy "Approved students and admins can read holidays"
  on public.holidays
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

-- Only Admin / Super Admin can Add, Edit, Delete holidays
drop policy if exists "Admins can insert holidays" on public.holidays;
create policy "Admins can insert holidays"
  on public.holidays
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

drop policy if exists "Admins can update holidays" on public.holidays;
create policy "Admins can update holidays"
  on public.holidays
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

drop policy if exists "Admins can delete holidays" on public.holidays;
create policy "Admins can delete holidays"
  on public.holidays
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

-- Seed exact Holiday rows from attached Holiday List (only if table is empty)
insert into public.holidays (date, day, holiday_name, type)
select v.date, v.day, v.holiday_name, v.type
from (
  values
    ('25.12.2026', 'Friday', 'Christmas', 'Festival'),
    ('19.02.2027', 'Friday', 'Shiv Jayanti', 'National'),
    ('06.03.2027', 'Saturday', 'Mahashivratri', 'Festival'),
    ('10.03.2027', 'Wednesday', 'Ramzan Eid', 'Festival'),
    ('23.03.2027', 'Tuesday', 'Dhulivandan', 'Festival'),
    ('26.03.2027', 'Friday', 'Good Friday', 'Festival'),
    ('07.04.2027', 'Wednesday', 'Gudi Padwa', 'Festival'),
    ('14.04.2027', 'Wednesday', 'Dr. Babasaheb Ambedkar Jayanti', 'National'),
    ('15.04.2027', 'Thursday', 'Shri Ram Navami', 'Festival'),
    ('02.05.2027 to 14.06.2027', 'Saturday to Monday', 'Summer Vacation', 'Vacation')
) as v(date, day, holiday_name, type)
where not exists (select 1 from public.holidays);

notify pgrst, 'reload schema';
