-- Rollback for 20261130_006_complete_live_repair.sql
begin;

drop function if exists public.mark_query_admin_seen(bigint);
drop function if exists public.super_admin_update_student_subject_results(uuid, jsonb);
drop function if exists public.reset_student_result_edits(uuid);
drop function if exists public.save_student_subject_results(jsonb);
drop function if exists public.get_admin_mcq_tests(text);
drop function if exists public.normalize_subject_key(text);

drop table if exists public.result_admin_instructions cascade;
drop table if exists public.student_subject_results cascade;

alter table public.student_queries
  drop column if exists admin_seen_at;

alter table public.mcq_tests
  drop column if exists is_active;

commit;

notify pgrst, 'reload schema';
