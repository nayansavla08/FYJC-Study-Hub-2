-- Rollback for Phase 10 Migration: My Result FYJC Commerce Calculator

begin;

drop function if exists public.admin_upsert_result_sheet(text, text, text, text, jsonb);
drop function if exists public.admin_list_result_sheets();
drop function if exists public.get_my_result_sheet();
drop function if exists public.save_student_result_sheet(text, text, text, jsonb);
drop function if exists public.internal_validate_result_mark(text, numeric);
drop table if exists public.my_result_subject_rows cascade;
drop table if exists public.my_result_records cascade;

commit;
