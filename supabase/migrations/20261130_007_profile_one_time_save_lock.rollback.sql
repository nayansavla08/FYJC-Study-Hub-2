-- Rollback for 20261130_007_profile_one_time_save_lock.sql

begin;

drop function if exists public.super_admin_update_student_profile(uuid, text, text, text, text, text, boolean);
drop function if exists public.save_student_profile_once(text, text, text, text, text);
drop index if exists public.profiles_unique_student_roll_no_idx;

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() is not null and auth.uid() = id)
  with check (auth.uid() is not null and auth.uid() = id);

create or replace function public.unlock_student_profile(
  p_student_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null or not public.is_registered_super_admin() then
    raise exception 'Only the Super Admin can unlock student profiles';
  end if;

  update public.profiles
  set profile_locked = false,
      updated_at = now()
  where id = p_student_id
    and lower(trim(coalesce(role, ''))) = 'student';

  return found;
end;
$$;

commit;

notify pgrst, 'reload schema';
