-- Rollback for 20261201_012_audit_remediation_drafts_notifications.sql

begin;

-- Restore Phase 6 reset_mcq_test_attempt definition
create or replace function public.reset_mcq_test_attempt(
  p_student_id uuid,
  p_subject_id text,
  p_test_key text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null or not public.is_registered_super_admin() then
    raise exception 'Only the Super Admin can reset student MCQ attempts';
  end if;

  delete from public.mcq_test_attempts
  where student_id = p_student_id
    and public.normalize_subject_key(subject_id) = coalesce(nullif(public.normalize_subject_key(p_subject_id), ''), 'general')
    and test_key = trim(coalesce(p_test_key, ''));

  return true;
end;
$$;

revoke all on function public.reset_mcq_test_attempt(uuid, text, text) from public, anon;
grant execute on function public.reset_mcq_test_attempt(uuid, text, text) to authenticated, service_role;

-- Restore prior holiday read policy
drop policy if exists "Approved students view active holidays" on public.holidays;
create policy "Approved students and admins can read holidays"
  on public.holidays
  for select
  to authenticated
  using (public.is_admin() or public.is_approved_student());

drop index if exists public.holidays_is_withdrawn_idx;
alter table public.holidays
  drop column if exists is_withdrawn,
  drop column if exists status;

-- Drop announcement read tracking & extra metadata columns
drop table if exists public.announcement_reads cascade;
alter table public.announcements
  drop column if exists title,
  drop column if exists subject_name,
  drop column if exists target_tab,
  drop column if exists target_subject_id;

-- Drop admin content drafts table
drop table if exists public.content_drafts cascade;

commit;

notify pgrst, 'reload schema';
