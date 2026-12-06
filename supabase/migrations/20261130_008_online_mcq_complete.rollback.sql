-- Rollback for Phase 8 Online MCQ Test Migration
-- Restores Phase 6 MCQ RPCs pointing to public.mcq_tests and removes Phase 8 tables.

begin;

drop function if exists public.admin_delete_mcq_test(text, uuid[]);
drop function if exists public.admin_save_mcq_test(text, text, text, integer, boolean, jsonb);
drop function if exists public.get_admin_mcq_results();
drop function if exists public.submit_mcq_test(text, text, jsonb, uuid[], integer);
drop function if exists public.get_student_mcq_tests(text);
drop function if exists public.get_admin_mcq_tests(text);

drop table if exists public.mcq_results;
drop table if exists public.mcq_questions;

alter table public.mcq_tests
  drop column if exists explanation;

create or replace function public.get_student_mcq_tests(
  p_subject_id text default null
)
returns table (
  id uuid,
  subject_id text,
  test_group_id text,
  test_title text,
  time_limit_minutes integer,
  question text,
  option_a text,
  option_b text,
  option_c text,
  option_d text,
  is_active boolean,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_is_admin boolean := public.is_admin();
  v_norm_req text := public.normalize_subject_key(p_subject_id);
begin
  if auth.uid() is null
     or (not v_is_admin and not public.is_approved_student()) then
    raise exception 'Only approved students or administrators can access MCQ tests';
  end if;

  return query
  select
    m.id,
    m.subject_id,
    m.test_group_id,
    m.test_title,
    m.time_limit_minutes,
    m.question,
    m.option_a,
    m.option_b,
    m.option_c,
    m.option_d,
    coalesce(m.is_active, true) as is_active,
    m.created_at
  from public.mcq_tests m
  where
    (v_is_admin or coalesce(m.is_active, true) = true)
    and (
      v_norm_req = ''
      or nullif(trim(coalesce(m.subject_id, '')), '') is null
      or public.normalize_subject_key(m.subject_id) = v_norm_req
    )
  order by m.created_at desc, m.id asc;
end;
$$;

revoke all on function public.get_student_mcq_tests(text) from public, anon;
grant execute on function public.get_student_mcq_tests(text) to authenticated, service_role;

create or replace function public.get_admin_mcq_tests(
  p_subject_id text default null
)
returns table (
  id uuid,
  subject_id text,
  test_group_id text,
  test_title text,
  time_limit_minutes integer,
  question text,
  option_a text,
  option_b text,
  option_c text,
  option_d text,
  correct_answer text,
  is_active boolean,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_norm_req text := public.normalize_subject_key(p_subject_id);
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only administrators can inspect MCQ answer keys';
  end if;

  return query
  select
    m.id,
    m.subject_id,
    m.test_group_id,
    m.test_title,
    m.time_limit_minutes,
    m.question,
    m.option_a,
    m.option_b,
    m.option_c,
    m.option_d,
    m.correct_answer,
    coalesce(m.is_active, true) as is_active,
    m.created_at
  from public.mcq_tests m
  where
    v_norm_req = ''
    or nullif(trim(coalesce(m.subject_id, '')), '') is null
    or public.normalize_subject_key(m.subject_id) = v_norm_req
  order by m.created_at desc, m.id asc;
end;
$$;

revoke all on function public.get_admin_mcq_tests(text) from public, anon;
grant execute on function public.get_admin_mcq_tests(text) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
