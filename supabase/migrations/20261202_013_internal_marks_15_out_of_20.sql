-- Migration: Keep Internal column max out of 20 while defaulting each subject's internal marks to 15
-- Safe & Idempotent.

begin;

create or replace function public.save_student_result_sheet(
  p_student_name text,
  p_roll_no text,
  p_division text,
  p_marks jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_profile record;
  v_name text;
  v_roll text;
  v_div text;
  v_key text;
  v_existing public.my_result_records%rowtype;
  v_subjects text[] := array['english', 'economics', 'ocm', 'bk', 'sp', 'it'];
  v_labels text[] := array[
    'English',
    'Economics',
    'Organisation of Commerce and Management',
    'Book Keeping & Accountancy',
    'S.P. / Maths',
    'Information Technology'
  ];
  v_idx integer;
  v_subj text;
  v_label text;
  v_in_subj jsonb;
  v_old_subj jsonb;
  v_ut1 numeric;
  v_terminal numeric;
  v_ut2 numeric;
  v_annual numeric;
  v_internal numeric;
  v_row_total numeric;
  v_any_student_input boolean := false;
  v_grand_total numeric := 0;
  v_percentage numeric := 0;
  v_sanitized_marks jsonb := '{}'::jsonb;
  v_now_text text;
  v_next_count integer;
  v_history jsonb;
  v_entry jsonb;
  v_saved public.my_result_records%rowtype;
  v_admin_edited boolean := false;
begin
  if v_uid is null or not public.is_approved_student() then
    raise exception 'Only approved logged-in students can save their result.';
  end if;

  select first_name, surname, roll_no, division
  into v_profile
  from public.profiles
  where id = v_uid;

  v_name := coalesce(
    nullif(trim(concat_ws(' ', v_profile.first_name, v_profile.surname)), ''),
    nullif(trim(coalesce(p_student_name, '')), ''),
    'Student'
  );
  v_roll := coalesce(nullif(trim(v_profile.roll_no), ''), trim(coalesce(p_roll_no, '')));
  v_div := coalesce(nullif(trim(v_profile.division), ''), trim(coalesce(p_division, '')));
  v_key := 'uid:' || v_uid::text;

  select *
  into v_existing
  from public.my_result_records
  where student_id = v_uid
     or student_key = v_key
  order by updated_at desc
  limit 1;

  v_admin_edited := coalesce(v_existing.last_updated_by, '') ilike '%Super Admin%';

  for v_idx in 1..array_length(v_subjects, 1) loop
    v_subj := v_subjects[v_idx];
    v_label := v_labels[v_idx];
    v_in_subj := coalesce(p_marks -> v_subj, '{}'::jsonb);
    v_old_subj := coalesce(v_existing.marks -> v_subj, '{}'::jsonb);

    v_ut1 := public.internal_validate_result_mark(v_in_subj ->> 'ut1', 25);
    v_terminal := public.internal_validate_result_mark(v_in_subj ->> 'terminal', 50);

    -- Locked columns stay server-controlled (max 20, default 15 per subject)
    v_ut2 := public.internal_validate_result_mark(v_old_subj ->> 'ut2', 25);
    v_annual := public.internal_validate_result_mark(v_old_subj ->> 'annual', 80);
    v_internal := coalesce(
      public.internal_validate_result_mark(v_old_subj ->> 'internal', 20),
      15
    );
    if not v_admin_edited and v_internal = 20 then
      v_internal := 15;
    end if;

    if v_ut1 is not null or v_terminal is not null then
      v_any_student_input := true;
    end if;

    v_sanitized_marks := v_sanitized_marks || jsonb_build_object(
      v_subj,
      jsonb_build_object(
        'ut1', coalesce(v_ut1::text, ''),
        'terminal', coalesce(v_terminal::text, ''),
        'ut2', coalesce(v_ut2::text, ''),
        'annual', coalesce(v_annual::text, ''),
        'internal', v_internal::text
      )
    );

    if v_ut1 is not null or v_terminal is not null or v_ut2 is not null or v_annual is not null then
      v_row_total := coalesce(v_ut1, 0) + coalesce(v_terminal, 0) + coalesce(v_ut2, 0) + coalesce(v_annual, 0) + v_internal;
      v_grand_total := v_grand_total + v_row_total;
    else
      v_row_total := null;
    end if;

    insert into public.my_result_subject_rows (
      student_id, student_key, student_name, roll_no, division,
      subject_id, subject_label, ut1, terminal, ut2, annual, internal,
      total_200, is_pass, marks_required_to_pass, updated_at
    )
    values (
      v_uid, v_key, v_name, v_roll, v_div,
      v_subj, v_label, v_ut1, v_terminal, v_ut2, v_annual, v_internal,
      v_row_total,
      coalesce(v_row_total >= 70, false),
      case when v_row_total is null then 70 else greatest(0, 70 - v_row_total) end,
      now()
    )
    on conflict (student_key, subject_id) do update
      set student_id = excluded.student_id,
          student_name = excluded.student_name,
          roll_no = excluded.roll_no,
          division = excluded.division,
          subject_label = excluded.subject_label,
          ut1 = excluded.ut1,
          terminal = excluded.terminal,
          ut2 = excluded.ut2,
          annual = excluded.annual,
          internal = excluded.internal,
          total_200 = excluded.total_200,
          is_pass = excluded.is_pass,
          marks_required_to_pass = excluded.marks_required_to_pass,
          updated_at = now();
  end loop;

  if not v_any_student_input then
    raise exception 'Please enter your marks before saving.';
  end if;

  v_percentage := round((v_grand_total / 1200.0) * 100.0, 2);
  v_now_text := to_char(now() at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI AM');
  v_next_count := coalesce(v_existing.update_count, 0) + 1;

  v_entry := jsonb_build_object(
    'id', gen_random_uuid()::text,
    'updateNumber', v_next_count,
    'updatedBy', v_name || ' (Student)',
    'updatedAt', v_now_text,
    'note', 'Student updated Unit Test 1 / Terminal marks.',
    'marksSnapshot', v_sanitized_marks
  );

  v_history := jsonb_build_array(v_entry) || coalesce(v_existing.history, '[]'::jsonb);

  insert into public.my_result_records (
    student_key, student_id, student_name, roll_no, division,
    marks, grand_total, percentage, update_count, last_updated_by, last_updated_at, history, updated_at
  )
  values (
    v_key, v_uid, v_name, v_roll, v_div,
    v_sanitized_marks, v_grand_total, v_percentage, v_next_count, v_name || ' (Student)', v_now_text, v_history, now()
  )
  on conflict (student_key) do update
    set student_id = excluded.student_id,
        student_name = excluded.student_name,
        roll_no = excluded.roll_no,
        division = excluded.division,
        marks = excluded.marks,
        grand_total = excluded.grand_total,
        percentage = excluded.percentage,
        update_count = excluded.update_count,
        last_updated_by = excluded.last_updated_by,
        last_updated_at = excluded.last_updated_at,
        history = excluded.history,
        updated_at = now()
  returning * into v_saved;

  return jsonb_build_object(
    'id', v_saved.student_key,
    'student', jsonb_build_object(
      'name', v_saved.student_name,
      'rollNo', v_saved.roll_no,
      'division', v_saved.division,
      'studentId', v_saved.student_id::text
    ),
    'marks', v_saved.marks,
    'updateCount', v_saved.update_count,
    'lastUpdatedBy', v_saved.last_updated_by,
    'lastUpdatedAt', v_saved.last_updated_at,
    'history', v_saved.history
  );
end;
$$;

create or replace function public.admin_upsert_result_sheet(
  p_student_key text,
  p_student_name text,
  p_roll_no text,
  p_division text,
  p_marks jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text := trim(coalesce(p_student_name, ''));
  v_roll text := trim(coalesce(p_roll_no, ''));
  v_div text := trim(coalesce(p_division, ''));
  v_key text := trim(coalesce(p_student_key, ''));
  v_matched_uid uuid;
  v_existing public.my_result_records%rowtype;
  v_subjects text[] := array['english', 'economics', 'ocm', 'bk', 'sp', 'it'];
  v_labels text[] := array[
    'English',
    'Economics',
    'Organisation of Commerce and Management',
    'Book Keeping & Accountancy',
    'S.P. / Maths',
    'Information Technology'
  ];
  v_idx integer;
  v_subj text;
  v_label text;
  v_in_subj jsonb;
  v_ut1 numeric;
  v_terminal numeric;
  v_ut2 numeric;
  v_annual numeric;
  v_internal numeric;
  v_row_total numeric;
  v_grand_total numeric := 0;
  v_percentage numeric := 0;
  v_sanitized_marks jsonb := '{}'::jsonb;
  v_now_text text;
  v_next_count integer;
  v_history jsonb;
  v_entry jsonb;
  v_saved public.my_result_records%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  if v_name = '' or v_roll = '' or v_div = '' then
    raise exception 'Student Name, Roll No, and Division are required.';
  end if;

  if v_key = '' then
    v_key := lower(regexp_replace(v_name, '[^a-zA-Z0-9]+', '-', 'g'))
      || '__' || lower(regexp_replace(v_roll, '[^a-zA-Z0-9]+', '-', 'g'))
      || '__' || lower(regexp_replace(v_div, '[^a-zA-Z0-9]+', '-', 'g'));
  end if;

  select *
  into v_existing
  from public.my_result_records
  where student_key = v_key
  limit 1;

  v_matched_uid := v_existing.student_id;
  if v_matched_uid is null then
    select id
    into v_matched_uid
    from public.profiles
    where lower(trim(coalesce(roll_no, ''))) = lower(v_roll)
      and lower(trim(coalesce(division, ''))) = lower(v_div)
    limit 1;
    if v_matched_uid is not null then
      v_key := 'uid:' || v_matched_uid::text;
      select *
      into v_existing
      from public.my_result_records
      where student_key = v_key or student_id = v_matched_uid
      limit 1;
    end if;
  end if;

  for v_idx in 1..array_length(v_subjects, 1) loop
    v_subj := v_subjects[v_idx];
    v_label := v_labels[v_idx];
    v_in_subj := coalesce(p_marks -> v_subj, '{}'::jsonb);

    v_ut1 := public.internal_validate_result_mark(v_in_subj ->> 'ut1', 25);
    v_terminal := public.internal_validate_result_mark(v_in_subj ->> 'terminal', 50);
    v_ut2 := public.internal_validate_result_mark(v_in_subj ->> 'ut2', 25);
    v_annual := public.internal_validate_result_mark(v_in_subj ->> 'annual', 80);
    v_internal := coalesce(
      public.internal_validate_result_mark(v_in_subj ->> 'internal', 20),
      15
    );

    v_sanitized_marks := v_sanitized_marks || jsonb_build_object(
      v_subj,
      jsonb_build_object(
        'ut1', coalesce(v_ut1::text, ''),
        'terminal', coalesce(v_terminal::text, ''),
        'ut2', coalesce(v_ut2::text, ''),
        'annual', coalesce(v_annual::text, ''),
        'internal', v_internal::text
      )
    );

    if v_ut1 is not null or v_terminal is not null or v_ut2 is not null or v_annual is not null or v_internal <> 15 then
      v_row_total := coalesce(v_ut1, 0) + coalesce(v_terminal, 0) + coalesce(v_ut2, 0) + coalesce(v_annual, 0) + v_internal;
      v_grand_total := v_grand_total + v_row_total;
    else
      v_row_total := null;
    end if;

    insert into public.my_result_subject_rows (
      student_id, student_key, student_name, roll_no, division,
      subject_id, subject_label, ut1, terminal, ut2, annual, internal,
      total_200, is_pass, marks_required_to_pass, updated_at
    )
    values (
      v_matched_uid, v_key, v_name, v_roll, v_div,
      v_subj, v_label, v_ut1, v_terminal, v_ut2, v_annual, v_internal,
      v_row_total,
      coalesce(v_row_total >= 70, false),
      case when v_row_total is null then 70 else greatest(0, 70 - v_row_total) end,
      now()
    )
    on conflict (student_key, subject_id) do update
      set student_id = excluded.student_id,
          student_name = excluded.student_name,
          roll_no = excluded.roll_no,
          division = excluded.division,
          subject_label = excluded.subject_label,
          ut1 = excluded.ut1,
          terminal = excluded.terminal,
          ut2 = excluded.ut2,
          annual = excluded.annual,
          internal = excluded.internal,
          total_200 = excluded.total_200,
          is_pass = excluded.is_pass,
          marks_required_to_pass = excluded.marks_required_to_pass,
          updated_at = now();
  end loop;

  v_percentage := round((v_grand_total / 1200.0) * 100.0, 2);
  v_now_text := to_char(now() at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI AM');
  v_next_count := coalesce(v_existing.update_count, 0) + 1;

  v_entry := jsonb_build_object(
    'id', gen_random_uuid()::text,
    'updateNumber', v_next_count,
    'updatedBy', 'Nayan Sanwala (Super Admin)',
    'updatedAt', v_now_text,
    'note', 'Super Admin updated full exam marks.',
    'marksSnapshot', v_sanitized_marks
  );

  v_history := jsonb_build_array(v_entry) || coalesce(v_existing.history, '[]'::jsonb);

  insert into public.my_result_records (
    student_key, student_id, student_name, roll_no, division,
    marks, grand_total, percentage, update_count, last_updated_by, last_updated_at, history, updated_at
  )
  values (
    v_key, v_matched_uid, v_name, v_roll, v_div,
    v_sanitized_marks, v_grand_total, v_percentage, v_next_count, 'Nayan Sanwala (Super Admin)', v_now_text, v_history, now()
  )
  on conflict (student_key) do update
    set student_id = coalesce(excluded.student_id, public.my_result_records.student_id),
        student_name = excluded.student_name,
        roll_no = excluded.roll_no,
        division = excluded.division,
        marks = excluded.marks,
        grand_total = excluded.grand_total,
        percentage = excluded.percentage,
        update_count = excluded.update_count,
        last_updated_by = excluded.last_updated_by,
        last_updated_at = excluded.last_updated_at,
        history = excluded.history,
        updated_at = now()
  returning * into v_saved;

  return jsonb_build_object(
    'id', v_saved.student_key,
    'student', jsonb_build_object(
      'name', v_saved.student_name,
      'rollNo', v_saved.roll_no,
      'division', v_saved.division,
      'studentId', v_saved.student_id::text
    ),
    'marks', v_saved.marks,
    'updateCount', v_saved.update_count,
    'lastUpdatedBy', v_saved.last_updated_by,
    'lastUpdatedAt', v_saved.last_updated_at,
    'history', v_saved.history
  );
end;
$$;

commit;
