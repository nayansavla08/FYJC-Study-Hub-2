-- Rollback for Migration 015
begin;
-- Re-apply 20261202_014_registration_approval_flow.sql if reverting batch requirement on save_student_profile_once.
commit;

notify pgrst, 'reload schema';
