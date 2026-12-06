-- Migration 017: Sync public.holidays table with the official 2026-2027 Holiday List
-- Safe & Idempotent.

begin;

-- Remove old pre-December 2026 seeded rows and Summer Vacation
delete from public.holidays
where (
  (trim(date) = '26.01.2026' and lower(trim(holiday_name)) = 'republic day')
  or (trim(date) = '01.05.2026' and lower(trim(holiday_name)) = 'maharashtra day')
  or (trim(date) = '17.07.2026' and lower(trim(holiday_name)) = 'ashadhi ekadashi')
  or (trim(date) = '15.08.2026' and lower(trim(holiday_name)) = 'independence day')
  or (trim(date) = '28.08.2026' and lower(trim(holiday_name)) = 'raksha bandhan')
  or (trim(date) = '14.09.2026' and lower(trim(holiday_name)) = 'ganesh chaturthi')
  or (trim(date) = '25.09.2026' and lower(trim(holiday_name)) = 'anant chaturdashi')
  or (trim(date) = '02.10.2026' and lower(trim(holiday_name)) = 'mahatma gandhi jayanti')
  or (trim(date) = '20.10.2026' and lower(trim(holiday_name)) = 'dussehra')
  or (trim(date) = '06.11.2026 to 20.11.2026' and lower(trim(holiday_name)) = 'diwali vacation')
  or (trim(date) = '24.11.2026' and lower(trim(holiday_name)) = 'guru nanak jayanti')
  or lower(trim(holiday_name)) = 'summer vacation'
);

-- Update spellings to match official list exactly
update public.holidays
set holiday_name = 'Shivaji Jayanti'
where trim(date) = '19.02.2027'
  and lower(trim(holiday_name)) = 'shiv jayanti';

update public.holidays
set holiday_name = 'Gudhi Padwa'
where trim(date) = '07.04.2027'
  and lower(trim(holiday_name)) = 'gudi padwa';

-- Ensure all 9 official holidays exist
insert into public.holidays (date, day, holiday_name, type, is_withdrawn, status)
select v.date, v.day, v.holiday_name, v.type, false, 'active'
from (
  values
    ('25.12.2026', 'Friday', 'Christmas', 'Festival'),
    ('19.02.2027', 'Friday', 'Shivaji Jayanti', 'National'),
    ('06.03.2027', 'Saturday', 'Mahashivratri', 'Festival'),
    ('10.03.2027', 'Wednesday', 'Ramzan Eid', 'Festival'),
    ('23.03.2027', 'Tuesday', 'Dhulivandan', 'Festival'),
    ('26.03.2027', 'Friday', 'Good Friday', 'Festival'),
    ('07.04.2027', 'Wednesday', 'Gudhi Padwa', 'Festival'),
    ('14.04.2027', 'Wednesday', 'Dr. Babasaheb Ambedkar Jayanti', 'National'),
    ('15.04.2027', 'Thursday', 'Shri Ram Navami', 'Festival')
) as v(date, day, holiday_name, type)
where not exists (
  select 1
  from public.holidays h
  where trim(h.date) = trim(v.date)
    and lower(trim(h.holiday_name)) = lower(trim(v.holiday_name))
);

commit;
