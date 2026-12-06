-- Rollback for Phase 5 Feature & Lock Migration: 20261129_005_study_hub_features_and_locks.sql
-- Restores the exact Phase 4 database state.

begin;

drop function if exists public.super_admin_update_student_profile(uuid, text, text, boolean);
drop function if exists public.unlock_student_profile(uuid);
drop function if exists public.mark_query_reply_seen(bigint);
drop function if exists public.reset_mcq_test_attempt(uuid, text, text);
drop function if exists public.get_student_mcq_attempts(text);

-- Restore Phase 3 protect_profile_sensitive_fields()
create or replace function public.protect_profile_sensitive_fields()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_jwt_role text := lower(trim(coalesce(auth.jwt() ->> 'role', '')));
  v_jwt_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_is_super_admin boolean := false;
  v_is_admin boolean := false;
begin
  if v_uid is null then
    if v_jwt_role in ('anon', 'authenticated') then
      raise exception 'Authenticated user context required';
    end if;
    return new;
  end if;

  v_is_super_admin := public.is_registered_super_admin();
  v_is_admin := public.is_admin();

  if tg_op = 'INSERT' then
    if not v_is_super_admin then
      if new.id is distinct from v_uid then
        raise exception 'Cannot create profile for another user';
      end if;

      if lower(trim(coalesce(new.role, 'student'))) <> 'student' then
        raise exception 'Self-registered profiles must have student role';
      end if;

      if lower(trim(coalesce(new.approval_status, 'pending'))) <> 'pending' then
        raise exception 'Self-registered profiles must start with pending approval_status';
      end if;

      if v_jwt_email <> '' and lower(trim(coalesce(new.email, ''))) <> v_jwt_email then
        raise exception 'Profile email must match authenticated account email';
      end if;

      new.role := 'student';
      new.approval_status := 'pending';
    end if;

    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id then
      raise exception 'Profile id cannot be modified';
    end if;

    if new.created_at is distinct from old.created_at then
      raise exception 'Profile created_at cannot be modified';
    end if;

    if new.email is distinct from old.email and not v_is_super_admin then
      raise exception 'Profile email cannot be modified';
    end if;

    if new.approval_status is distinct from old.approval_status then
      if not v_is_super_admin then
        if not v_is_admin then
          raise exception 'Students cannot modify approval_status';
        end if;
        raise exception 'Only the registered Super Admin can modify approval_status';
      end if;
    end if;

    if v_is_admin and not v_is_super_admin and old.id is distinct from v_uid then
      if lower(trim(coalesce(old.role, ''))) <> 'student' then
        raise exception 'Only the Super Admin can modify administrator accounts';
      end if;
    end if;

    return new;
  end if;

  return new;
end;
$$;

-- Restore Phase 4 submit_mcq_test()
create or replace function public.submit_mcq_test(
  p_subject_id text,
  p_test_id text,
  p_answers jsonb default '{}'::jsonb,
  p_question_ids uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
  v_is_completed_approved_student boolean := false;
  v_answers jsonb := coalesce(p_answers, '{}'::jsonb);
  v_subject text := trim(coalesce(p_subject_id, ''));
  v_test_id text := trim(coalesce(p_test_id, ''));
  v_match_mode text := null;
  v_test_title text := null;
  v_resolved_test_name text := null;
  v_resolved_subject text := null;
  v_total integer := 0;
  v_correct integer := 0;
  v_percent integer := 0;
  v_duplicate_suppressed boolean := false;
  v_question_results jsonb := '{}'::jsonb;
  v_row record;
  v_correct_idx integer;
  v_chosen_raw text;
  v_chosen_idx integer;
  v_is_correct boolean;
  v_norm_correct text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  v_is_admin := public.is_admin();

  select exists (
    select 1
    from public.profiles p
    where p.id = v_uid
      and lower(trim(coalesce(p.role, ''))) = 'student'
      and p.profile_completed = true
      and lower(trim(coalesce(p.approval_status, ''))) = 'approved'
  ) into v_is_completed_approved_student;

  if not v_is_admin and not v_is_completed_approved_student then
    raise exception 'Only approved students with completed profiles can submit MCQ tests';
  end if;

  if v_test_id = '' then
    raise exception 'Test identifier is required';
  end if;

  if exists (
    select 1
    from public.mcq_tests m
    where m.test_group_id = v_test_id
      and (
        v_subject = ''
        or nullif(trim(coalesce(m.subject_id, '')), '') is null
        or trim(m.subject_id) = v_subject
      )
  ) then
    v_match_mode := 'group';
  elsif exists (
    select 1
    from public.mcq_tests m
    where nullif(trim(coalesce(m.test_group_id, '')), '') is null
      and m.test_title = v_test_id
      and (
        v_subject = ''
        or nullif(trim(coalesce(m.subject_id, '')), '') is null
        or trim(m.subject_id) = v_subject
      )
  ) then
    v_match_mode := 'title';
  elsif p_question_ids is not null and cardinality(p_question_ids) > 0 then
    v_match_mode := 'legacy_ids';
  else
    raise exception 'MCQ test not found';
  end if;

  for v_row in
    select
      m.id,
      m.test_title,
      m.option_a,
      m.option_b,
      m.option_c,
      m.option_d,
      m.correct_answer
    from public.mcq_tests m
    where (
      v_subject = ''
      or nullif(trim(coalesce(m.subject_id, '')), '') is null
      or trim(m.subject_id) = v_subject
    )
    and (
      (v_match_mode = 'group' and m.test_group_id = v_test_id)
      or (
        v_match_mode = 'title'
        and nullif(trim(coalesce(m.test_group_id, '')), '') is null
        and m.test_title = v_test_id
      )
      or (
        v_match_mode = 'legacy_ids'
        and m.id = any(p_question_ids)
        and nullif(trim(coalesce(m.test_group_id, '')), '') is null
        and nullif(trim(coalesce(m.test_title, '')), '') is null
      )
    )
    order by m.created_at desc, m.id asc
  loop
    v_total := v_total + 1;
    if v_test_title is null and nullif(trim(coalesce(v_row.test_title, '')), '') is not null then
      v_test_title := trim(v_row.test_title);
    end if;

    v_norm_correct := upper(trim(coalesce(v_row.correct_answer, '')));
    v_correct_idx := case
      when v_norm_correct in ('A', 'OPTION A', '0') then 0
      when v_norm_correct in ('B', 'OPTION B', '1') then 1
      when v_norm_correct in ('C', 'OPTION C', '2') then 2
      when v_norm_correct in ('D', 'OPTION D', '3') then 3
      when lower(trim(coalesce(v_row.option_a, ''))) = lower(trim(coalesce(v_row.correct_answer, ''))) then 0
      when lower(trim(coalesce(v_row.option_b, ''))) = lower(trim(coalesce(v_row.correct_answer, ''))) then 1
      when lower(trim(coalesce(v_row.option_c, ''))) = lower(trim(coalesce(v_row.correct_answer, ''))) then 2
      when lower(trim(coalesce(v_row.option_d, ''))) = lower(trim(coalesce(v_row.correct_answer, ''))) then 3
      else 0
    end;

    v_chosen_raw := upper(trim(coalesce(v_answers ->> v_row.id::text, '')));
    v_chosen_idx := case
      when v_chosen_raw in ('0', 'A') then 0
      when v_chosen_raw in ('1', 'B') then 1
      when v_chosen_raw in ('2', 'C') then 2
      when v_chosen_raw in ('3', 'D') then 3
      else null
    end;

    v_is_correct := (v_chosen_idx is not null and v_chosen_idx = v_correct_idx);
    if v_is_correct then
      v_correct := v_correct + 1;
    end if;

    v_question_results := v_question_results || jsonb_build_object(
      v_row.id::text,
      jsonb_build_object(
        'chosen_index', v_chosen_idx,
        'correct_index', v_correct_idx,
        'is_correct', v_is_correct
      )
    );
  end loop;

  if v_total = 0 then
    raise exception 'MCQ test questions not found';
  end if;

  v_percent := round((v_correct::numeric / v_total::numeric) * 100)::integer;
  v_resolved_test_name := coalesce(v_test_title, 'Online MCQ Test');
  v_resolved_subject := coalesce(nullif(v_subject, ''), 'General');

  if not v_is_admin then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtext(v_uid::text || ':' || v_test_id)
    );

    if exists (
      select 1
      from public.test_results tr
      where tr.student_id = v_uid
        and tr.test_name = v_resolved_test_name
        and tr.subject = v_resolved_subject
        and tr.marks_obtained = v_correct
        and tr.total_marks = v_total
        and tr.test_date = current_date
        and tr.created_at >= now() - interval '5 seconds'
    ) then
      v_duplicate_suppressed := true;
    else
      insert into public.test_results (
        student_id,
        test_name,
        subject,
        marks_obtained,
        total_marks,
        test_date
      )
      values (
        v_uid,
        v_resolved_test_name,
        v_resolved_subject,
        v_correct,
        v_total,
        current_date
      );
    end if;
  end if;

  return jsonb_build_object(
    'correct', v_correct,
    'total', v_total,
    'percent', v_percent,
    'duplicate_suppressed', v_duplicate_suppressed,
    'question_results', v_question_results
  );
end;
$$;

-- Restore Phase 4 policies on student_queries, test_results, mcq_tests
drop policy if exists "Students view own queries" on public.student_queries;
create policy "Students view own queries"
  on public.student_queries
  for select
  to authenticated
  using (
    public.is_admin()
    or (
      student_id = auth.uid()
      and exists (
        select 1
        from public.profiles p
        where p.id = auth.uid()
          and lower(trim(coalesce(p.role, ''))) = 'student'
          and p.profile_completed = true
          and lower(trim(coalesce(p.approval_status, ''))) = 'approved'
      )
    )
  );

drop policy if exists "Approved students send queries" on public.student_queries;
create policy "Approved students send queries"
  on public.student_queries
  for insert
  to authenticated
  with check (
    student_id = auth.uid()
    and coalesce(admin_reply, '') = ''
    and replied_at is null
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and lower(trim(coalesce(p.role, ''))) = 'student'
        and p.profile_completed = true
        and lower(trim(coalesce(p.approval_status, ''))) = 'approved'
    )
  );

drop policy if exists "Admins reply to queries" on public.student_queries;
create policy "Admins reply to queries"
  on public.student_queries
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins manage queries" on public.student_queries;
create policy "Admins manage queries"
  on public.student_queries
  for delete
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins manage test results" on public.test_results;
create policy "Admins manage test results"
  on public.test_results
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins manage mcq_tests" on public.mcq_tests;
create policy "Admins manage mcq_tests"
  on public.mcq_tests
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

alter table public.profiles
  drop column if exists profile_locked,
  drop column if exists phone;

alter table public.student_queries
  drop column if exists reply_seen_at;

alter table public.test_results
  drop column if exists attachment_name,
  drop column if exists attachment_path;

drop table if exists public.mcq_test_attempts;
drop table if exists public.exam_portions;
drop table if exists public.examination_timetables;
drop table if exists public.evs_project_items;

commit;

notify pgrst, 'reload schema';
