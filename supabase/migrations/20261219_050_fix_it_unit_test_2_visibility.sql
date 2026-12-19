-- Migration 050: Fix IT Unit Test 2 Student Visibility, Permanent Active/Deactivate Toggle & Server-Graded Submit
-- Safe, Additive & Idempotent (does NOT delete any existing tests, papers, or student submissions).

begin;

-- ============================================================================
-- 1. ENSURE public.it_exam_papers HAS ALL VISIBILITY COLUMNS (INCLUDING is_visible_to_students)
-- ============================================================================
create table if not exists public.it_exam_papers (
  paper_id text primary key,
  title text not null,
  subtitle text not null default 'Online Examination Paper',
  board_title text not null default 'Maharashtra State Board of Secondary & Higher Secondary Education',
  exam_heading text not null default 'Online Examination Std-XI (FYJC)',
  board text not null default 'HSC',
  class_name text not null default 'FYJC',
  subject text not null default 'IT',
  subject_code text not null default '99',
  college_index_no text not null default '3304004',
  batch text not null default 'B1',
  batch_prefix text not null default 'B1',
  placement_section text not null default 'Unit Tests',
  duration_minutes integer not null default 120 check (duration_minutes >= 5 and duration_minutes <= 360),
  total_marks numeric(10, 2) not null default 0,
  pass_percentage integer not null default 35 check (pass_percentage >= 1 and pass_percentage <= 100),
  invigilator_code text not null default 'INV2026',
  invigilator_password text not null default '1234',
  status text not null default 'draft' check (status in ('draft', 'published')),
  is_published boolean not null default false,
  is_active boolean not null default true,
  visible_to_students boolean generated always as (is_published and is_active) stored,
  sections jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.it_exam_papers
  add column if not exists board text not null default 'HSC',
  add column if not exists class_name text not null default 'FYJC',
  add column if not exists subject text not null default 'IT',
  add column if not exists is_published boolean not null default false,
  add column if not exists is_active boolean not null default true;

do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'it_exam_papers'
      and column_name = 'is_visible_to_students'
  ) then
    alter table public.it_exam_papers
      add column is_visible_to_students boolean
      generated always as (coalesce(is_published, false) and coalesce(is_active, false)) stored;
  end if;
end $$;

-- Normalize existing mapping so Student filter always matches HSC / FYJC / IT (no data deleted)
update public.it_exam_papers
set board = coalesce(nullif(upper(trim(board)), ''), 'HSC'),
    class_name = coalesce(nullif(upper(trim(class_name)), ''), 'FYJC'),
    subject = coalesce(nullif(trim(subject), ''), 'IT'),
    is_active = coalesce(is_active, true),
    is_published = case when lower(trim(coalesce(status, ''))) = 'published' then true else coalesce(is_published, false) end
where board is null
   or trim(board) = ''
   or class_name is null
   or trim(class_name) = ''
   or subject is null
   or trim(subject) = ''
   or is_active is null
   or is_published is null;

-- Seed Unit Test-2 Practice Paper ONLY if not already present in Supabase
-- (Fixes empty it_exam_papers table on Vercel where local data/portal-db.json is unavailable)
insert into public.it_exam_papers (
  paper_id,
  title,
  subtitle,
  board_title,
  exam_heading,
  board,
  class_name,
  subject,
  subject_code,
  college_index_no,
  batch,
  batch_prefix,
  placement_section,
  duration_minutes,
  total_marks,
  pass_percentage,
  invigilator_code,
  invigilator_password,
  status,
  is_published,
  is_active,
  sections
)
values (
  'FYJC_IT_TEST_2027',
  'UNIT TEST-2  (PRACTICE PAPER)',
  'FYJC Information Technology Examination Paper',
  'Maharashtra State Board of Secondary & Higher Secondary Education',
  'Online Examination Std-XI (FYJC)',
  'HSC',
  'FYJC',
  'IT',
  '99',
  '3304004',
  'B1',
  'B1',
  'Mock Tests',
  5,
  5,
  35,
  'N1234',
  'V4567',
  'published',
  true,
  true,
  $json$[
    {
      "id": "Q1",
      "shortLabel": "Q1",
      "title": "Question No 1. FILL IN THE BLANKS",
      "type": "fill-blank",
      "marksPerQuestion": 1,
      "questionCount": 5,
      "totalMarks": 5,
      "marksFormula": "5 x 1 = 5 Marks",
      "markingScheme": {
        "marksPerCorrect": 1,
        "wrongMarks": 0,
        "negativeMarkingEnabled": false,
        "negativeMarks": 0.25
      },
      "questions": [
        { "id": "q1_q1_7889", "label": "Q1", "prompt": "Data is _________ facts.", "correctText": ["raw"] },
        { "id": "q1_q2_7889", "label": "Q2", "prompt": "A _________ is a collection of interrelated data which helps in efficient retrieval, inserting, and deleting of data.", "correctText": ["Database"] },
        { "id": "q1_q3_7889", "label": "Q3", "prompt": "DBMS stands for Database _________ System.", "correctText": ["Management"] },
        { "id": "q1_q4_7889", "label": "Q4", "prompt": "A record in a relational database table is also called a _________.", "correctText": ["Tuple"] },
        { "id": "q1_q5_7889", "label": "Q5", "prompt": "Structured Query Language is commonly abbreviated as _________.", "correctText": ["SQL"] }
      ]
    }
  ]$json$::jsonb
)
on conflict (paper_id) do update
set board = coalesce(nullif(upper(trim(public.it_exam_papers.board)), ''), 'HSC'),
    class_name = coalesce(nullif(upper(trim(public.it_exam_papers.class_name)), ''), 'FYJC'),
    subject = coalesce(nullif(trim(public.it_exam_papers.subject), ''), 'IT');

-- Ensure any already-published Unit Test 2 row is active & visible (never touches intentionally deactivated tests if status='draft')
update public.it_exam_papers
set is_active = true,
    is_published = true,
    status = 'published'
where paper_id = 'FYJC_IT_TEST_2027'
  and status = 'published';

-- ============================================================================
-- 2. FIX STUDENT ACCESS HELPER (Allows Approved, Non-Blocked Students & Admins)
-- ============================================================================
create or replace function public.can_access_active_it_exam()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select
    public.is_admin()
    or public.is_approved_student()
    or (
      auth.uid() is not null
      and exists (
        select 1
        from public.profiles p
        where (
          p.id = auth.uid()
          or (
            coalesce(auth.jwt() ->> 'email', '') <> ''
            and lower(p.email) = lower(auth.jwt() ->> 'email')
          )
        )
          and lower(trim(coalesce(p.role, 'student'))) = 'student'
          and lower(trim(coalesce(p.approval_status, 'pending'))) = 'approved'
          and coalesce(p.is_blocked, false) = false
      )
    );
$$;

revoke all on function public.can_access_active_it_exam() from public, anon;
grant execute on function public.can_access_active_it_exam() to authenticated;

-- ============================================================================
-- 3. ENSURE SAFE STUDENT RPC RETURNS ALL ACTIVE + PUBLISHED IT EXAMS
--    (Strips invigilator code, finish password & answer keys)
-- ============================================================================
create or replace function public.get_student_it_exam_papers()
returns table (
  paper_id text,
  title text,
  subtitle text,
  board_title text,
  exam_heading text,
  board text,
  class_name text,
  subject text,
  subject_code text,
  college_index_no text,
  batch text,
  batch_prefix text,
  placement_section text,
  duration_minutes integer,
  total_marks numeric,
  pass_percentage integer,
  status text,
  is_published boolean,
  is_active boolean,
  visible_to_students boolean,
  sections jsonb,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
stable
set search_path = public
as $$
begin
  if not public.can_access_active_it_exam() then
    return;
  end if;

  return query
  select
    p.paper_id,
    p.title,
    p.subtitle,
    p.board_title,
    p.exam_heading,
    coalesce(nullif(upper(trim(p.board)), ''), 'HSC') as board,
    coalesce(nullif(upper(trim(p.class_name)), ''), 'FYJC') as class_name,
    coalesce(nullif(trim(p.subject), ''), 'IT') as subject,
    p.subject_code,
    p.college_index_no,
    p.batch,
    p.batch_prefix,
    p.placement_section,
    p.duration_minutes,
    p.total_marks,
    p.pass_percentage,
    p.status,
    p.is_published,
    p.is_active,
    (coalesce(p.is_published, false) and coalesce(p.is_active, false)) as visible_to_students,
    coalesce(
      (
        select jsonb_agg(
          (sec - 'questions') || jsonb_build_object(
            'questions',
            coalesce(
              (
                select jsonb_agg(
                  jsonb_build_object(
                    'id', q -> 'id',
                    'label', q -> 'label',
                    'prompt', q -> 'prompt',
                    'options', q -> 'options',
                    'matchLeft', q -> 'matchLeft',
                    'matchRight', q -> 'matchRight'
                  )
                )
                from jsonb_array_elements(coalesce(sec -> 'questions', '[]'::jsonb)) as q
              ),
              '[]'::jsonb
            )
          )
        )
        from jsonb_array_elements(coalesce(p.sections, '[]'::jsonb)) as sec
      ),
      '[]'::jsonb
    ) as sections,
    p.created_at,
    p.updated_at
  from public.it_exam_papers p
  where coalesce(p.is_active, false) = true
    and coalesce(p.is_published, false) = true
  order by p.updated_at desc;
end;
$$;

revoke all on function public.get_student_it_exam_papers() from public, anon;
grant execute on function public.get_student_it_exam_papers() to authenticated;

-- Keep invigilator & finish verification RPCs aligned with can_access_active_it_exam()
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

create or replace function public.verify_it_exam_finish(
  p_paper_id text,
  p_password text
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
  return exists (
    select 1
    from public.it_exam_papers p
    where p.paper_id = p_paper_id
      and (public.is_admin() or (coalesce(p.is_published, false) = true and coalesce(p.is_active, false) = true))
      and trim(coalesce(p.invigilator_password, '')) = trim(coalesce(p_password, ''))
      and trim(coalesce(p.invigilator_password, '')) <> ''
  );
end;
$$;

revoke all on function public.verify_it_exam_finish(text, text) from public, anon;
grant execute on function public.verify_it_exam_finish(text, text) to authenticated;

-- ============================================================================
-- 4. SERVER-GRADED SUBMISSION RPC FOR VERCEL (Result + Correct Keys + PDF)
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
  v_paper public.it_exam_papers;
  v_sec jsonb;
  v_q jsonb;
  v_sec_id text;
  v_sec_title text;
  v_sec_type text;
  v_q_id text;
  v_q_label text;
  v_q_prompt text;
  v_marks_per_q numeric;
  v_sec_earned numeric;
  v_sec_max numeric;
  v_sec_answered integer;
  v_sec_total integer;
  v_total_earned numeric := 0;
  v_auto_max numeric := 0;
  v_subjective_max numeric := 0;
  v_student_raw jsonb;
  v_student_text text;
  v_student_resp_display text;
  v_correct_display text;
  v_status text;
  v_awarded numeric;
  v_is_correct boolean;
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
  v_attempt_id text;
  v_now timestamptz := now();
  v_match_key text;
  v_match_expected text;
  v_match_given text;
  v_match_hits integer;
begin
  if not public.can_access_active_it_exam() then
    raise exception 'Only approved students or admins can submit this exam.';
  end if;

  select * into v_paper
  from public.it_exam_papers p
  where p.paper_id = p_paper_id
    and (public.is_admin() or (coalesce(p.is_published, false) = true and coalesce(p.is_active, false) = true));

  if not found then
    raise exception 'Exam paper not found or currently inactive.';
  end if;

  for v_sec in select * from jsonb_array_elements(coalesce(v_paper.sections, '[]'::jsonb))
  loop
    v_sec_id := coalesce(v_sec ->> 'id', 'Q1');
    v_sec_title := coalesce(v_sec ->> 'title', v_sec_id);
    v_sec_type := coalesce(v_sec ->> 'type', 'fill-blank');
    v_marks_per_q := coalesce((v_sec -> 'markingScheme' ->> 'marksPerCorrect')::numeric, (v_sec ->> 'marksPerQuestion')::numeric, 1);
    v_sec_earned := 0;
    v_sec_max := 0;
    v_sec_answered := 0;
    v_sec_total := 0;

    for v_q in select * from jsonb_array_elements(coalesce(v_sec -> 'questions', '[]'::jsonb))
    loop
      v_q_id := coalesce(v_q ->> 'id', '');
      v_q_label := coalesce(v_q ->> 'label', 'Q1');
      v_q_prompt := coalesce(v_q ->> 'prompt', '');
      v_student_raw := coalesce(p_answers -> v_sec_id -> v_q_id, 'null'::jsonb);
      v_awarded := 0;
      v_status := 'Skipped';
      v_student_resp_display := 'Not Answered';
      v_correct_display := '';

      if v_sec_type = 'fill-blank' then
        v_sec_total := v_sec_total + 1;
        v_sec_max := v_sec_max + v_marks_per_q;
        v_auto_max := v_auto_max + v_marks_per_q;
        v_student_text := case when jsonb_typeof(v_student_raw) = 'string' then trim(v_student_raw #>> '{}') else '' end;
        v_expected_arr := coalesce(v_q -> 'correctText', '[]'::jsonb);
        v_correct_display := upper(coalesce(v_expected_arr ->> 0, ''));

        if v_student_text <> '' then
          v_sec_answered := v_sec_answered + 1;
          v_student_resp_display := v_student_text;
          v_is_correct := false;
          for v_expected_item in select jsonb_array_elements_text(v_expected_arr)
          loop
            if lower(regexp_replace(trim(v_student_text), '\s+', ' ', 'g')) =
               lower(regexp_replace(trim(v_expected_item), '\s+', ' ', 'g')) then
              v_is_correct := true;
            end if;
          end loop;
          if v_is_correct then
            v_awarded := v_marks_per_q;
            v_status := 'Correct';
          else
            v_status := 'Wrong';
          end if;
        end if;
        v_sec_earned := v_sec_earned + v_awarded;

      elsif v_sec_type = 'true-false' then
        v_sec_total := v_sec_total + 1;
        v_sec_max := v_sec_max + v_marks_per_q;
        v_auto_max := v_auto_max + v_marks_per_q;
        v_student_text := case when jsonb_typeof(v_student_raw) = 'string' then trim(v_student_raw #>> '{}') else '' end;
        v_correct_display := coalesce(v_q ->> 'correctBoolean', 'True');
        if v_student_text <> '' then
          v_sec_answered := v_sec_answered + 1;
          v_student_resp_display := v_student_text;
          if lower(v_student_text) = lower(v_correct_display) then
            v_awarded := v_marks_per_q;
            v_status := 'Correct';
          else
            v_status := 'Wrong';
          end if;
        end if;
        v_sec_earned := v_sec_earned + v_awarded;

      elsif v_sec_type = 'mcq-single' then
        v_sec_total := v_sec_total + 1;
        v_sec_max := v_sec_max + v_marks_per_q;
        v_auto_max := v_auto_max + v_marks_per_q;
        v_correct_idx := coalesce((v_q ->> 'correctOptionIndex')::integer, 0);
        v_correct_display := coalesce(v_q -> 'options' ->> v_correct_idx, '');
        if jsonb_typeof(v_student_raw) = 'number' then
          v_chosen_idx := (v_student_raw #>> '{}')::integer;
          v_sec_answered := v_sec_answered + 1;
          v_student_resp_display := coalesce(v_q -> 'options' ->> v_chosen_idx, '');
          if v_chosen_idx = v_correct_idx then
            v_awarded := v_marks_per_q;
            v_status := 'Correct';
          else
            v_status := 'Wrong';
          end if;
        end if;
        v_sec_earned := v_sec_earned + v_awarded;

      elsif v_sec_type in ('mcq-two', 'mcq-three') then
        v_sec_total := v_sec_total + 1;
        v_sec_max := v_sec_max + v_marks_per_q;
        v_auto_max := v_auto_max + v_marks_per_q;
        select coalesce(array_agg(val::integer order by val::integer), '{}'::integer[])
          into v_correct_indices
          from jsonb_array_elements_text(coalesce(v_q -> 'correctOptionIndices', '[]'::jsonb)) as val;
        select coalesce(string_agg(coalesce(v_q -> 'options' ->> idx, idx::text), ', '), '')
          into v_correct_display
          from unnest(v_correct_indices) as idx;

        if jsonb_typeof(v_student_raw) = 'array' and jsonb_array_length(v_student_raw) > 0 then
          select coalesce(array_agg(val::integer order by val::integer), '{}'::integer[])
            into v_chosen_indices
            from jsonb_array_elements_text(v_student_raw) as val;
          v_sec_answered := v_sec_answered + 1;
          select coalesce(string_agg(coalesce(v_q -> 'options' ->> idx, idx::text), ', '), '')
            into v_student_resp_display
            from unnest(v_chosen_indices) as idx;
          if v_chosen_indices = v_correct_indices then
            v_awarded := v_marks_per_q;
            v_status := 'Correct';
          else
            v_status := 'Wrong';
          end if;
        end if;
        v_sec_earned := v_sec_earned + v_awarded;

      elsif v_sec_type = 'match' then
        v_sec_total := v_sec_total + 4;
        v_sec_max := v_sec_max + (4 * v_marks_per_q);
        v_auto_max := v_auto_max + (4 * v_marks_per_q);
        v_match_hits := 0;
        v_correct_display := '';
        v_student_resp_display := '';
        for v_match_key in select unnest(array['A','B','C','D'])
        loop
          v_match_expected := trim(coalesce(v_q -> 'correctMatches' ->> v_match_key, ''));
          v_match_given := case when jsonb_typeof(v_student_raw) = 'object' then trim(coalesce(v_student_raw ->> v_match_key, '')) else '' end;
          v_correct_display := v_correct_display || case when v_correct_display = '' then '' else ', ' end || v_match_key || '->' || v_match_expected;
          if v_match_given <> '' then
            v_sec_answered := v_sec_answered + 1;
            v_student_resp_display := v_student_resp_display || case when v_student_resp_display = '' then '' else ', ' end || v_match_key || '->' || v_match_given;
            if v_match_given = v_match_expected then
              v_match_hits := v_match_hits + 1;
            end if;
          end if;
        end loop;
        if v_student_resp_display = '' then
          v_student_resp_display := 'Not Answered';
          v_status := 'Skipped';
        elsif v_match_hits = 4 then
          v_status := 'Correct';
        else
          v_status := 'Wrong';
        end if;
        v_awarded := v_match_hits * v_marks_per_q;
        v_sec_earned := v_sec_earned + v_awarded;

      else
        -- short-answer / program (subjective, manual grading)
        v_sec_total := v_sec_total + 1;
        v_sec_max := v_sec_max + v_marks_per_q;
        v_subjective_max := v_subjective_max + v_marks_per_q;
        v_student_text := case when jsonb_typeof(v_student_raw) = 'string' then trim(v_student_raw #>> '{}') else '' end;
        v_correct_display := coalesce(v_q ->> 'modelAnswer', 'Evaluated by teacher');
        if v_student_text <> '' then
          v_sec_answered := v_sec_answered + 1;
          v_student_resp_display := v_student_text;
          v_status := 'Pending';
        else
          v_status := 'Skipped';
        end if;
      end if;

      v_question_evaluations := v_question_evaluations || jsonb_build_array(
        jsonb_build_object(
          'sectionId', v_sec_id,
          'sectionTitle', v_sec_title,
          'questionNumber', v_sec_id || ' - ' || v_q_label,
          'questionText', v_q_prompt,
          'studentResponse', v_student_resp_display,
          'correctAnswer', v_correct_display,
          'resultStatus', v_status,
          'marksAwarded', v_awarded,
          'maxMarks', case when v_sec_type = 'match' then 4 * v_marks_per_q else v_marks_per_q end
        )
      );
    end loop;

    v_total_earned := v_total_earned + v_sec_earned;
    v_section_breakdown := v_section_breakdown || jsonb_build_array(
      jsonb_build_object(
        'sectionId', v_sec_id,
        'title', v_sec_title,
        'earned', v_sec_earned,
        'max', v_sec_max,
        'answeredCount', v_sec_answered,
        'totalCount', v_sec_total
      )
    );
  end loop;

  if v_auto_max > 0 then
    v_percentage := round((v_total_earned / v_auto_max) * 100)::integer;
  elsif coalesce(v_paper.total_marks, 0) > 0 then
    v_percentage := round((v_total_earned / v_paper.total_marks) * 100)::integer;
  end if;
  v_passed := (v_percentage >= coalesce(v_paper.pass_percentage, 35));
  v_attempt_id := 'ATT-' || (floor(extract(epoch from v_now) * 1000))::bigint::text || '-' || lpad((floor(random() * 999))::integer::text, 3, '0');

  insert into public.it_exam_submissions (
    attempt_id, paper_id, paper_title, subject, subject_code, college_index_no, batch,
    student_id, student_name, division, roll_no, seat_no, stream,
    time_taken_seconds, auto_graded_score, auto_graded_max, subjective_max, total_paper_marks,
    percentage, passed, pass_percentage, answers, section_breakdown, question_evaluations, submitted_at
  ) values (
    v_attempt_id, v_paper.paper_id, v_paper.title, v_paper.subject, v_paper.subject_code, v_paper.college_index_no, v_paper.batch,
    auth.uid(), coalesce(nullif(trim(p_student_name), ''), 'Student'),
    coalesce(nullif(trim(p_division), ''), '-'),
    coalesce(nullif(trim(p_roll_number), ''), '-'),
    coalesce(nullif(trim(p_seat_no), ''), '-'),
    coalesce(nullif(trim(p_stream), ''), 'Commerce'),
    greatest(0, coalesce(p_time_taken_seconds, 0)),
    v_total_earned, v_auto_max, v_subjective_max, greatest(v_paper.total_marks, v_auto_max + v_subjective_max),
    v_percentage, v_passed, coalesce(v_paper.pass_percentage, 35),
    coalesce(p_answers, '{}'::jsonb), v_section_breakdown, v_question_evaluations, v_now
  );

  return jsonb_build_object(
    'attemptId', v_attempt_id,
    'paperId', v_paper.paper_id,
    'paperTitle', v_paper.title,
    'subject', v_paper.subject,
    'subjectCode', v_paper.subject_code,
    'collegeIndexNo', v_paper.college_index_no,
    'batch', v_paper.batch,
    'studentId', auth.uid(),
    'studentName', coalesce(nullif(trim(p_student_name), ''), 'Student'),
    'division', coalesce(nullif(trim(p_division), ''), '-'),
    'rollNumber', coalesce(nullif(trim(p_roll_number), ''), '-'),
    'seatNo', coalesce(nullif(trim(p_seat_no), ''), '-'),
    'stream', coalesce(nullif(trim(p_stream), ''), 'Commerce'),
    'completedAt', v_now,
    'timeTakenSeconds', greatest(0, coalesce(p_time_taken_seconds, 0)),
    'autoGradedScore', v_total_earned,
    'autoGradedMax', v_auto_max,
    'subjectiveMax', v_subjective_max,
    'totalPaperMarks', greatest(v_paper.total_marks, v_auto_max + v_subjective_max),
    'percentage', v_percentage,
    'passed', v_passed,
    'passPercentage', coalesce(v_paper.pass_percentage, 35),
    'answers', coalesce(p_answers, '{}'::jsonb),
    'sectionBreakdown', v_section_breakdown,
    'questionEvaluations', v_question_evaluations
  );
end;
$$;

revoke all on function public.submit_student_it_exam(text, text, text, text, text, text, jsonb, integer) from public, anon;
grant execute on function public.submit_student_it_exam(text, text, text, text, text, text, jsonb, integer) to authenticated;

-- ============================================================================
-- 5. ALIGN public.mcq_tests WITH is_active & is_visible_to_students (No Data Deleted)
-- ============================================================================
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'mcq_tests'
  ) then
    alter table public.mcq_tests
      add column if not exists is_active boolean not null default true,
      add column if not exists is_published boolean not null default true,
      add column if not exists board text not null default 'HSC',
      add column if not exists class_name text not null default 'FYJC';

    if not exists (
      select 1 from information_schema.columns
      where table_schema = 'public'
        and table_name = 'mcq_tests'
        and column_name = 'is_visible_to_students'
    ) then
      alter table public.mcq_tests
        add column is_visible_to_students boolean
        generated always as (coalesce(is_active, false) and coalesce(is_published, true)) stored;
    end if;

    alter table public.mcq_tests enable row level security;
    drop policy if exists "Approved students and admins can read mcq_tests" on public.mcq_tests;
    create policy "Approved students and admins can read mcq_tests"
      on public.mcq_tests
      for select
      to authenticated
      using (
        public.is_admin()
        or (
          public.can_access_active_it_exam()
          and coalesce(is_active, false) = true
          and coalesce(is_published, true) = true
        )
      );
  end if;
end $$;

-- ============================================================================
-- 6. ENABLE REALTIME UPDATES FOR INSTANT ADMIN -> STUDENT TOGGLE SYNC
-- ============================================================================
do $$
begin
  if exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    begin
      alter publication supabase_realtime add table public.it_exam_papers;
    exception when duplicate_object then
      null;
    end;
  end if;
end $$;

commit;
