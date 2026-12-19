-- Migration 051: Server-Graded IT Exam Scoring (Fixes 0 / Fail) + Strict ONE Student, ONE Attempt Lock
-- Safe, Additive & Idempotent (does NOT delete any existing papers or student submissions).

begin;

-- ============================================================================
-- 1. SERVER-GRADED SUBMIT RPC (Grades against real answer keys in it_exam_papers
--    and ENFORCES compulsory ONE student, ONE attempt per test. Admin is exempt.)
-- ============================================================================
create or replace function public.submit_student_it_exam(
  p_paper_id text,
  p_seat_no text,
  p_student_name text,
  p_division text,
  p_roll_number text,
  p_stream text,
  p_answers jsonb,
  p_time_taken_seconds integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_admin boolean := public.is_admin();
  v_paper public.it_exam_papers;
  v_sec jsonb;
  v_q jsonb;
  v_sec_id text;
  v_sec_title text;
  v_sec_type text;
  v_sec_short text;
  v_marks_per_q numeric;
  v_wrong_marks numeric;
  v_neg_enabled boolean;
  v_neg_deduction numeric;
  v_sec_total_cfg numeric;
  v_sec_earned numeric;
  v_sec_max numeric;
  v_sec_answered integer;
  v_sec_total integer;
  v_total_earned numeric := 0;
  v_auto_max numeric := 0;
  v_subjective_max numeric := 0;
  v_q_id text;
  v_q_label text;
  v_q_prompt text;
  v_student_raw jsonb;
  v_student_text text;
  v_student_resp_display text;
  v_correct_display text;
  v_status text;
  v_awarded numeric;
  v_is_correct boolean;
  v_attempted boolean;
  v_expected_arr jsonb;
  v_expected_item text;
  v_chosen_idx integer;
  v_correct_idx integer;
  v_chosen_indices integer[];
  v_correct_indices integer[];
  v_section_breakdown jsonb := '[]'::jsonb;
  v_question_evaluations jsonb := '[]'::jsonb;
  v_percentage integer := 0;
  v_passed boolean := false;
  v_pass_pct integer := 35;
  v_attempt_id text;
  v_now timestamptz := now();
  v_match_key text;
  v_match_expected text;
  v_match_given text;
  v_match_left_text text;
  v_match_right_text text;
  v_match_user_text text;
  v_match_keys jsonb;
  v_existing_attempt_id text;
begin
  if not public.can_access_active_it_exam() then
    raise exception 'Only approved students or admins can submit this exam.';
  end if;

  -- Lock paper+student check inside transaction to prevent double-submit race condition
  perform pg_advisory_xact_lock(
    hashtext('it_exam_attempt:' || coalesce(p_paper_id, '') || ':' || coalesce(auth.uid()::text, upper(trim(coalesce(p_seat_no, '')))))
  );

  -- Compulsory ONE STUDENT, ONE TEST, ONLY ONE ATTEMPT rule (Admin is exempt)
  if not v_is_admin then
    select s.attempt_id into v_existing_attempt_id
    from public.it_exam_submissions s
    where s.paper_id = p_paper_id
      and (
        (auth.uid() is not null and s.student_id = auth.uid())
        or (
          trim(coalesce(p_seat_no, '')) <> ''
          and upper(trim(coalesce(s.seat_no, ''))) = upper(trim(p_seat_no))
        )
      )
    limit 1;

    if v_existing_attempt_id is not null then
      raise exception 'You have already attempted this test.';
    end if;
  end if;

  select * into v_paper
  from public.it_exam_papers p
  where p.paper_id = p_paper_id
    and (
      v_is_admin
      or (coalesce(p.is_published, false) = true and coalesce(p.is_active, false) = true)
    );

  if not found then
    raise exception 'Exam paper not found or currently inactive.';
  end if;

  for v_sec in select * from jsonb_array_elements(coalesce(v_paper.sections, '[]'::jsonb))
  loop
    v_sec_id := coalesce(v_sec ->> 'id', 'Q1');
    v_sec_short := coalesce(nullif(trim(v_sec ->> 'shortLabel'), ''), v_sec_id);
    v_sec_title := coalesce(v_sec ->> 'title', v_sec_id);
    v_sec_type := coalesce(v_sec ->> 'type', 'fill-blank');
    v_marks_per_q := coalesce(
      (v_sec -> 'markingScheme' ->> 'marksPerCorrect')::numeric,
      (v_sec ->> 'marksPerQuestion')::numeric,
      1
    );
    v_wrong_marks := coalesce((v_sec -> 'markingScheme' ->> 'wrongMarks')::numeric, 0);
    v_neg_enabled := coalesce((v_sec -> 'markingScheme' ->> 'negativeMarkingEnabled')::boolean, false);
    v_neg_deduction := case
      when v_neg_enabled then abs(coalesce((v_sec -> 'markingScheme' ->> 'negativeMarks')::numeric, 0))
      else 0
    end;
    v_sec_total_cfg := coalesce((v_sec ->> 'totalMarks')::numeric, 0);

    v_sec_earned := 0;
    v_sec_max := 0;
    v_sec_answered := 0;
    v_sec_total := 0;

    if v_sec_type in ('short-answer', 'long-answer', 'program') then
      for v_q in select * from jsonb_array_elements(coalesce(v_sec -> 'questions', '[]'::jsonb))
      loop
        v_q_id := coalesce(v_q ->> 'id', '');
        v_q_label := coalesce(v_q ->> 'label', 'Q1');
        v_q_prompt := coalesce(v_q ->> 'prompt', '');
        v_student_raw := coalesce(p_answers -> v_sec_id -> v_q_id, 'null'::jsonb);
        v_student_text := case
          when jsonb_typeof(v_student_raw) = 'string' then trim(v_student_raw #>> '{}')
          else ''
        end;
        v_attempted := (v_student_text <> '');
        v_sec_total := v_sec_total + 1;
        v_sec_max := v_sec_max + v_marks_per_q;
        if v_attempted then
          v_sec_answered := v_sec_answered + 1;
        end if;
        v_question_evaluations := v_question_evaluations || jsonb_build_array(
          jsonb_build_object(
            'sectionId', v_sec_id,
            'sectionTitle', v_sec_title,
            'questionNumber', v_sec_short || ' - ' || v_q_label,
            'questionText', v_q_prompt,
            'studentResponse', case when v_attempted then v_student_text else 'Not Answered' end,
            'correctAnswer', coalesce(nullif(trim(v_q ->> 'modelAnswer'), ''), 'Teacher Evaluation'),
            'resultStatus', case when v_attempted then 'Pending Review' else 'Not Attempted' end,
            'marksAwarded', 0,
            'maxMarks', v_marks_per_q
          )
        );
      end loop;
      v_subjective_max := v_subjective_max + case when v_sec_total_cfg > 0 then v_sec_total_cfg else v_sec_max end;
      v_section_breakdown := v_section_breakdown || jsonb_build_array(
        jsonb_build_object(
          'sectionId', v_sec_id,
          'title', v_sec_title,
          'earned', null,
          'max', case when v_sec_total_cfg > 0 then v_sec_total_cfg else v_sec_max end,
          'answeredCount', v_sec_answered,
          'totalCount', v_sec_total
        )
      );
      continue;
    end if;

    if v_sec_type = 'match' then
      v_q := (v_sec -> 'questions' -> 0);
      v_q_id := coalesce(v_q ->> 'id', '');
      v_q_prompt := coalesce(v_q ->> 'prompt', 'Match the pair');
      v_student_raw := coalesce(p_answers -> v_sec_id -> v_q_id, '{}'::jsonb);
      select coalesce(jsonb_agg(k), '[]'::jsonb)
        into v_match_keys
        from jsonb_object_keys(coalesce(v_q -> 'correctMatches', '{}'::jsonb)) as k;

      for v_match_key in select jsonb_array_elements_text(v_match_keys)
      loop
        v_sec_total := v_sec_total + 1;
        v_sec_max := v_sec_max + v_marks_per_q;
        v_match_expected := trim(coalesce(v_q -> 'correctMatches' ->> v_match_key, ''));
        v_match_given := case
          when jsonb_typeof(v_student_raw) = 'object' then trim(coalesce(v_student_raw ->> v_match_key, ''))
          else ''
        end;
        v_attempted := (v_match_given <> '');
        if v_attempted then
          v_sec_answered := v_sec_answered + 1;
        end if;
        v_is_correct := (v_attempted and v_match_given = v_match_expected);
        v_awarded := case
          when not v_attempted then 0
          when v_is_correct then v_marks_per_q
          when v_neg_enabled and v_neg_deduction > 0 then -v_neg_deduction
          else v_wrong_marks
        end;
        v_sec_earned := v_sec_earned + v_awarded;

        select coalesce(elem ->> 'text', v_match_key) into v_match_left_text
          from jsonb_array_elements(coalesce(v_q -> 'matchLeft', '[]'::jsonb)) elem
          where elem ->> 'key' = v_match_key
          limit 1;
        select coalesce(elem ->> 'text', v_match_expected) into v_match_right_text
          from jsonb_array_elements(coalesce(v_q -> 'matchRight', '[]'::jsonb)) elem
          where elem ->> 'num' = v_match_expected
          limit 1;
        select elem ->> 'text' into v_match_user_text
          from jsonb_array_elements(coalesce(v_q -> 'matchRight', '[]'::jsonb)) elem
          where elem ->> 'num' = v_match_given
          limit 1;

        v_question_evaluations := v_question_evaluations || jsonb_build_array(
          jsonb_build_object(
            'sectionId', v_sec_id,
            'sectionTitle', v_sec_title,
            'questionNumber', v_sec_short || ' (' || v_match_key || ')',
            'questionText', v_q_prompt || ' — ' || v_match_key || ') ' || coalesce(v_match_left_text, v_match_key),
            'studentResponse', case
              when not v_attempted then 'Not Answered'
              when v_match_user_text is not null and v_match_user_text <> '' then v_match_given || ' (' || v_match_user_text || ')'
              else v_match_given
            end,
            'correctAnswer', v_match_expected || ' (' || coalesce(v_match_right_text, v_match_expected) || ')',
            'resultStatus', case when not v_attempted then 'Not Attempted' when v_is_correct then 'Correct' else 'Wrong' end,
            'marksAwarded', v_awarded,
            'maxMarks', v_marks_per_q
          )
        );
      end loop;
      v_auto_max := v_auto_max + case when v_sec_total_cfg > 0 then v_sec_total_cfg else v_sec_max end;
      v_total_earned := v_total_earned + v_sec_earned;
      v_section_breakdown := v_section_breakdown || jsonb_build_array(
        jsonb_build_object(
          'sectionId', v_sec_id,
          'title', v_sec_title,
          'earned', round(v_sec_earned, 2),
          'max', case when v_sec_total_cfg > 0 then v_sec_total_cfg else v_sec_max end,
          'answeredCount', v_sec_answered,
          'totalCount', v_sec_total
        )
      );
      continue;
    end if;

    for v_q in select * from jsonb_array_elements(coalesce(v_sec -> 'questions', '[]'::jsonb))
    loop
      v_q_id := coalesce(v_q ->> 'id', '');
      v_q_label := coalesce(v_q ->> 'label', 'Q1');
      v_q_prompt := coalesce(v_q ->> 'prompt', '');
      v_student_raw := coalesce(p_answers -> v_sec_id -> v_q_id, 'null'::jsonb);
      v_awarded := 0;
      v_is_correct := false;
      v_attempted := false;
      v_status := 'Not Attempted';
      v_student_resp_display := 'Not Answered';
      v_correct_display := '';
      v_sec_total := v_sec_total + 1;
      v_sec_max := v_sec_max + v_marks_per_q;

      if v_sec_type = 'fill-blank' then
        v_student_text := case
          when jsonb_typeof(v_student_raw) = 'string' then trim(v_student_raw #>> '{}')
          else ''
        end;
        v_attempted := (v_student_text <> '');
        v_expected_arr := coalesce(v_q -> 'correctText', '[]'::jsonb);
        select coalesce(upper(string_agg(trim(item), ' / ')), '')
          into v_correct_display
          from jsonb_array_elements_text(v_expected_arr) as item;

        if v_attempted then
          v_sec_answered := v_sec_answered + 1;
          v_student_resp_display := v_student_text;
          for v_expected_item in select jsonb_array_elements_text(v_expected_arr)
          loop
            if upper(trim(v_student_text)) = upper(trim(v_expected_item)) then
              v_is_correct := true;
            end if;
          end loop;
        end if;

      elsif v_sec_type = 'true-false' then
        v_student_text := case
          when jsonb_typeof(v_student_raw) = 'string' then trim(v_student_raw #>> '{}')
          else ''
        end;
        v_attempted := (v_student_text <> '');
        v_correct_display := coalesce(v_q ->> 'correctBoolean', '');
        if v_attempted then
          v_sec_answered := v_sec_answered + 1;
          v_student_resp_display := v_student_text;
          v_is_correct := (lower(v_student_text) = lower(trim(v_correct_display)));
        end if;

      elsif v_sec_type = 'mcq-single' then
        v_correct_idx := coalesce((v_q ->> 'correctOptionIndex')::integer, -1);
        v_correct_display := case
          when v_correct_idx >= 0 then coalesce(v_q -> 'options' ->> v_correct_idx, '')
          else ''
        end;
        -- Handle BOTH numeric (0) and string ("0") responses from ExamInterface
        if jsonb_typeof(v_student_raw) = 'number'
           or (jsonb_typeof(v_student_raw) = 'string' and trim(v_student_raw #>> '{}') ~ '^[0-9]+$') then
          v_chosen_idx := (trim(v_student_raw #>> '{}'))::integer;
          v_attempted := true;
          v_sec_answered := v_sec_answered + 1;
          v_student_resp_display := coalesce(v_q -> 'options' ->> v_chosen_idx, v_chosen_idx::text);
          v_is_correct := (v_chosen_idx = v_correct_idx);
        end if;

      elsif v_sec_type in ('mcq-two', 'mcq-three') then
        select coalesce(array_agg(val::integer order by val::integer), '{}'::integer[])
          into v_correct_indices
          from jsonb_array_elements_text(coalesce(v_q -> 'correctOptionIndices', '[]'::jsonb)) as val
          where trim(val) ~ '^[0-9]+$';
        select coalesce(string_agg(coalesce(v_q -> 'options' ->> idx, idx::text), ', '), '')
          into v_correct_display
          from unnest(v_correct_indices) as idx;

        if jsonb_typeof(v_student_raw) = 'array' and jsonb_array_length(v_student_raw) > 0 then
          select coalesce(array_agg(val::integer order by val::integer), '{}'::integer[])
            into v_chosen_indices
            from jsonb_array_elements_text(v_student_raw) as val
            where trim(val) ~ '^[0-9]+$';
          if array_length(v_chosen_indices, 1) > 0 then
            v_attempted := true;
            v_sec_answered := v_sec_answered + 1;
            select coalesce(string_agg(coalesce(v_q -> 'options' ->> idx, idx::text), ', '), '')
              into v_student_resp_display
              from unnest(v_chosen_indices) as idx;
            v_is_correct := (v_chosen_indices = v_correct_indices);
          end if;
        end if;
      end if;

      v_awarded := case
        when not v_attempted then 0
        when v_is_correct then v_marks_per_q
        when v_neg_enabled and v_neg_deduction > 0 then -v_neg_deduction
        else v_wrong_marks
      end;
      v_status := case
        when not v_attempted then 'Not Attempted'
        when v_is_correct then 'Correct'
        else 'Wrong'
      end;
      v_sec_earned := v_sec_earned + v_awarded;

      v_question_evaluations := v_question_evaluations || jsonb_build_array(
        jsonb_build_object(
          'sectionId', v_sec_id,
          'sectionTitle', v_sec_title,
          'questionNumber', v_sec_short || ' - ' || v_q_label,
          'questionText', v_q_prompt,
          'studentResponse', v_student_resp_display,
          'correctAnswer', v_correct_display,
          'resultStatus', v_status,
          'marksAwarded', v_awarded,
          'maxMarks', v_marks_per_q
        )
      );
    end loop;

    v_auto_max := v_auto_max + case when v_sec_total_cfg > 0 then v_sec_total_cfg else v_sec_max end;
    v_total_earned := v_total_earned + v_sec_earned;
    v_section_breakdown := v_section_breakdown || jsonb_build_array(
      jsonb_build_object(
        'sectionId', v_sec_id,
        'title', v_sec_title,
        'earned', round(v_sec_earned, 2),
        'max', case when v_sec_total_cfg > 0 then v_sec_total_cfg else v_sec_max end,
        'answeredCount', v_sec_answered,
        'totalCount', v_sec_total
      )
    );
  end loop;

  v_total_earned := round(greatest(0, v_total_earned), 2);
  v_pass_pct := coalesce(v_paper.pass_percentage, 35);
  if v_auto_max > 0 then
    v_percentage := round((v_total_earned / v_auto_max) * 100)::integer;
  else
    v_percentage := 0;
  end if;
  v_passed := (v_percentage >= v_pass_pct);
  v_attempt_id := 'ATT-' || (floor(extract(epoch from v_now) * 1000))::bigint::text || '-' || lpad((floor(random() * 999))::integer::text, 3, '0');

  insert into public.it_exam_submissions (
    attempt_id, paper_id, paper_title, subject, subject_code, college_index_no, batch,
    student_id, student_name, division, roll_no, seat_no, stream,
    time_taken_seconds, auto_graded_score, auto_graded_max, subjective_max, total_paper_marks,
    percentage, passed, pass_percentage, answers, section_breakdown, question_evaluations, submitted_at
  ) values (
    v_attempt_id, v_paper.paper_id, v_paper.title, v_paper.subject, v_paper.subject_code, v_paper.college_index_no,
    coalesce(nullif(trim(v_paper.batch_prefix), ''), 'B1') || ' (' || coalesce(nullif(trim(p_student_name), ''), 'Student') || ')',
    auth.uid(), coalesce(nullif(trim(p_student_name), ''), 'Student'),
    coalesce(nullif(trim(p_division), ''), '-'),
    coalesce(nullif(trim(p_roll_number), ''), '-'),
    coalesce(nullif(trim(p_seat_no), ''), '-'),
    coalesce(nullif(trim(p_stream), ''), 'Commerce'),
    greatest(1, coalesce(p_time_taken_seconds, 1)),
    v_total_earned, v_auto_max, v_subjective_max, greatest(coalesce(v_paper.total_marks, 0), v_auto_max + v_subjective_max),
    v_percentage, v_passed, v_pass_pct,
    coalesce(p_answers, '{}'::jsonb), v_section_breakdown, v_question_evaluations, v_now
  );

  return jsonb_build_object(
    'attemptId', v_attempt_id,
    'paperId', v_paper.paper_id,
    'paperTitle', v_paper.title,
    'subject', v_paper.subject,
    'subjectCode', v_paper.subject_code,
    'collegeIndexNo', v_paper.college_index_no,
    'batch', coalesce(nullif(trim(v_paper.batch_prefix), ''), 'B1') || ' (' || coalesce(nullif(trim(p_student_name), ''), 'Student') || ')',
    'studentId', auth.uid(),
    'studentName', coalesce(nullif(trim(p_student_name), ''), 'Student'),
    'division', coalesce(nullif(trim(p_division), ''), '-'),
    'rollNumber', coalesce(nullif(trim(p_roll_number), ''), '-'),
    'seatNo', coalesce(nullif(trim(p_seat_no), ''), '-'),
    'stream', coalesce(nullif(trim(p_stream), ''), 'Commerce'),
    'completedAt', v_now,
    'timeTakenSeconds', greatest(1, coalesce(p_time_taken_seconds, 1)),
    'autoGradedScore', v_total_earned,
    'autoGradedMax', v_auto_max,
    'subjectiveMax', v_subjective_max,
    'totalPaperMarks', greatest(coalesce(v_paper.total_marks, 0), v_auto_max + v_subjective_max),
    'percentage', v_percentage,
    'passed', v_passed,
    'passPercentage', v_pass_pct,
    'answers', coalesce(p_answers, '{}'::jsonb),
    'sectionBreakdown', v_section_breakdown,
    'questionEvaluations', v_question_evaluations
  );
end;
$$;

revoke all on function public.submit_student_it_exam(text, text, text, text, text, text, jsonb, integer) from public, anon;
grant execute on function public.submit_student_it_exam(text, text, text, text, text, text, jsonb, integer) to authenticated;

-- ============================================================================
-- 2. RPC TO FETCH CURRENT STUDENT'S OWN ATTEMPTS (For "View" Button & Lock)
-- ============================================================================
create or replace function public.get_my_it_exam_submissions()
returns jsonb
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'attemptId', s.attempt_id,
        'paperId', s.paper_id,
        'paperTitle', s.paper_title,
        'subject', s.subject,
        'subjectCode', s.subject_code,
        'collegeIndexNo', s.college_index_no,
        'batch', s.batch,
        'studentId', s.student_id,
        'studentName', s.student_name,
        'division', s.division,
        'rollNumber', s.roll_no,
        'seatNo', s.seat_no,
        'stream', s.stream,
        'completedAt', s.submitted_at,
        'timeTakenSeconds', s.time_taken_seconds,
        'autoGradedScore', s.auto_graded_score,
        'autoGradedMax', s.auto_graded_max,
        'subjectiveMax', s.subjective_max,
        'totalPaperMarks', s.total_paper_marks,
        'percentage', s.percentage,
        'passed', s.passed,
        'passPercentage', s.pass_percentage,
        'answers', s.answers,
        'sectionBreakdown', s.section_breakdown,
        'questionEvaluations', s.question_evaluations
      )
      order by s.submitted_at desc
    ),
    '[]'::jsonb
  )
  from public.it_exam_submissions s
  where auth.uid() is not null
    and s.student_id = auth.uid();
$$;

revoke all on function public.get_my_it_exam_submissions() from public, anon;
grant execute on function public.get_my_it_exam_submissions() to authenticated;

-- ============================================================================
-- 3. BLOCK RE-ATTEMPTING VIA DIRECT INSERT RLS (Admin remains exempt)
-- ============================================================================
drop policy if exists "Approved students insert own IT exam submissions" on public.it_exam_submissions;
create policy "Approved students insert own IT exam submissions"
  on public.it_exam_submissions
  for insert
  to authenticated
  with check (
    public.is_admin()
    or (
      public.can_access_active_it_exam()
      and student_id = auth.uid()
      and not exists (
        select 1
        from public.it_exam_submissions existing
        where existing.paper_id = it_exam_submissions.paper_id
          and existing.student_id = auth.uid()
      )
    )
  );

-- Also prevent already-attempted students from passing verify_it_exam_invigilator (Admin exempt)
create or replace function public.verify_it_exam_invigilator(
  p_paper_id text,
  p_code text
)
returns boolean
language plpgsql
security definer
stable
set search_path = public
as $$
begin
  if not public.can_access_active_it_exam() then
    return false;
  end if;
  if not public.is_admin() and exists (
    select 1 from public.it_exam_submissions s
    where s.paper_id = p_paper_id
      and s.student_id = auth.uid()
  ) then
    return false;
  end if;
  return exists (
    select 1
    from public.it_exam_papers p
    where p.paper_id = p_paper_id
      and (public.is_admin() or (coalesce(p.is_published, false) = true and coalesce(p.is_active, false) = true))
      and trim(coalesce(p.invigilator_code, '')) = trim(coalesce(p_code, ''))
      and trim(coalesce(p.invigilator_code, '')) <> ''
  );
end;
$$;

revoke all on function public.verify_it_exam_invigilator(text, text) from public, anon;
grant execute on function public.verify_it_exam_invigilator(text, text) to authenticated;

commit;
