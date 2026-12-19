-- Migration 052: Reset All Existing IT Online Test Attempts (One-Time) + Permanent Admin Reset Rights
-- Safe & Idempotent: ONLY deletes student attempts in public.it_exam_submissions.
-- NEVER deletes any exam paper in public.it_exam_papers!

begin;

-- ============================================================================
-- ISSUE 1 (ONE-TIME RESET): Reset ALL students' existing IT Online Test attempts
-- so every student sees "Start The Test" fresh as if they never attempted.
-- ============================================================================
delete from public.it_exam_submissions;

-- ============================================================================
-- ISSUE 2 (PERMANENT ADMIN RIGHTS): Allow Admin to delete individual attempts
-- or reset all attempts safely via RLS + SECURITY DEFINER RPCs.
-- Students can NEVER call these or delete their own attempts.
-- ============================================================================
drop policy if exists "Admins delete IT exam submissions" on public.it_exam_submissions;
create policy "Admins delete IT exam submissions"
  on public.it_exam_submissions
  for delete
  to authenticated
  using (public.is_admin());

-- Single student attempt reset (deletes ONLY the target attempt_id row)
create or replace function public.admin_reset_student_it_exam(
  p_attempt_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted public.it_exam_submissions;
begin
  if not public.is_admin() then
    raise exception 'Only Admin can reset a student test.';
  end if;

  if trim(coalesce(p_attempt_id, '')) = '' then
    raise exception 'Attempt ID is required.';
  end if;

  delete from public.it_exam_submissions
  where attempt_id = trim(p_attempt_id)
  returning * into v_deleted;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'error', 'Student test attempt not found.'
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'deletedAttemptId', v_deleted.attempt_id,
    'paperId', v_deleted.paper_id,
    'studentId', v_deleted.student_id,
    'seatNo', v_deleted.seat_no
  );
end;
$$;

revoke all on function public.admin_reset_student_it_exam(text) from public, anon;
grant execute on function public.admin_reset_student_it_exam(text) to authenticated;

-- Reset ALL student attempts for all (or one specific) IT Online Test
create or replace function public.admin_reset_all_it_exams(
  p_paper_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only Admin can reset student tests.';
  end if;

  if p_paper_id is not null and trim(p_paper_id) <> '' then
    delete from public.it_exam_submissions
    where paper_id = trim(p_paper_id);
  else
    delete from public.it_exam_submissions;
  end if;

  get diagnostics v_count = row_count;

  return jsonb_build_object(
    'ok', true,
    'deletedCount', v_count
  );
end;
$$;

revoke all on function public.admin_reset_all_it_exams(text) from public, anon;
grant execute on function public.admin_reset_all_it_exams(text) to authenticated;

-- Enable Realtime on it_exam_submissions so Student UI switches back to
-- "Start The Test" immediately when Admin resets a student's attempt.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'it_exam_submissions'
     ) then
    alter publication supabase_realtime add table public.it_exam_submissions;
  end if;
exception when others then
  -- Safe ignore if publication cannot be altered in this environment
  null;
end $$;

commit;
