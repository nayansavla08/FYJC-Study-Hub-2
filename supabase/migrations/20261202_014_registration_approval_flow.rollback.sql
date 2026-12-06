-- Rollback for Migration 014
begin;

drop function if exists public.super_admin_delete_student(uuid);
drop function if exists public.super_admin_update_student_profile(uuid, text, text, text, text, text, text, boolean, text);
drop function if exists public.save_student_profile_once(text, text, text, text, text, text, text);
drop policy if exists "Users can insert own profile" on public.profiles;

commit;

notify pgrst, 'reload schema';
