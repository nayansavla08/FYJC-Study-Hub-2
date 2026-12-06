-- Rollback for Phase 9 Migration (20261130_009_mcq_one_attempt_lock.sql)
begin;

drop function if exists public.check_student_mcq_attempt(text);
drop function if exists public.get_my_mcq_attempts();

alter table public.mcq_results
  drop constraint if exists mcq_results_one_attempt_per_student;

drop policy if exists "Approved students submit own mcq_results" on public.mcq_results;
create policy "Approved students submit own mcq_results"
  on public.mcq_results
  for insert
  to authenticated
  with check (student_id = auth.uid() and public.is_approved_student());

commit;

notify pgrst, 'reload schema';
