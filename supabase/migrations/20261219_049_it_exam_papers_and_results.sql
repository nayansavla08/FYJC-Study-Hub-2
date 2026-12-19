-- Migration 049: IT Unit Test / Online Exam Papers, Strict Student Visibility & Results Excel Support
-- Safe, Additive & Idempotent (does NOT delete any existing tests, papers, or student submissions).

begin;

-- ============================================================================
-- 1. ENSURE public.mcq_tests SUPPORTS CLEAR PUBLISH / ACTIVE / BOARD MAPPING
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

    update public.mcq_tests
    set is_active = coalesce(is_active, true),
        is_published = coalesce(is_published, true),
        board = coalesce(nullif(trim(board), ''), 'HSC'),
        class_name = coalesce(nullif(trim(class_name), ''), 'FYJC');
  end if;
end $$;

-- ============================================================================
-- 2. CREATE public.it_exam_papers (Replaces ephemeral local portal-db.json on Vercel)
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

create index if not exists idx_it_exam_papers_student_visible
  on public.it_exam_papers (is_published, is_active, board, class_name, subject);

alter table public.it_exam_papers enable row level security;
revoke all on table public.it_exam_papers from public, anon;
grant select, insert, update, delete on table public.it_exam_papers to authenticated;

drop policy if exists "Admins manage IT exam papers" on public.it_exam_papers;
create policy "Admins manage IT exam papers"
  on public.it_exam_papers
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Approved students read published active IT exam papers" on public.it_exam_papers;
-- Students read published & active papers strictly through public.get_student_it_exam_papers(),
-- which strips invigilator_code, invigilator_password, and answer keys.

-- Keep status and is_published always synchronized
create or replace function public.sync_it_exam_paper_publish_status()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    if new.is_published is null then
      new.is_published := (coalesce(new.status, 'draft') = 'published');
    end if;
    if new.is_active is null then
      new.is_active := true;
    end if;
    new.status := case when new.is_published then 'published' else 'draft' end;
  else
    if new.is_published is distinct from old.is_published then
      new.status := case when new.is_published then 'published' else 'draft' end;
    elsif new.status is distinct from old.status then
      new.is_published := (new.status = 'published');
    end if;
    new.is_active := coalesce(new.is_active, true);
  end if;

  new.board := coalesce(nullif(upper(trim(new.board)), ''), 'HSC');
  new.class_name := coalesce(nullif(upper(trim(new.class_name)), ''), 'FYJC');
  new.subject := coalesce(nullif(trim(new.subject), ''), 'IT');
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_sync_it_exam_paper_publish_status on public.it_exam_papers;
create trigger trg_sync_it_exam_paper_publish_status
  before insert or update on public.it_exam_papers
  for each row
  execute function public.sync_it_exam_paper_publish_status();

-- ============================================================================
-- 3. CREATE public.it_exam_submissions (Stores student attempts for Excel export)
-- ============================================================================
create table if not exists public.it_exam_submissions (
  attempt_id text primary key,
  paper_id text not null references public.it_exam_papers(paper_id) on delete cascade,
  paper_title text not null,
  subject text not null default 'IT',
  subject_code text not null default '99',
  college_index_no text not null default '3304004',
  batch text not null default 'B1',
  student_id uuid references auth.users(id) on delete set null,
  student_name text not null default 'Student',
  division text not null default '-',
  roll_no text not null default '-',
  seat_no text not null default '-',
  stream text not null default 'Commerce',
  time_taken_seconds integer not null default 0,
  auto_graded_score numeric(10, 2) not null default 0,
  auto_graded_max numeric(10, 2) not null default 0,
  subjective_max numeric(10, 2) not null default 0,
  total_paper_marks numeric(10, 2) not null default 0,
  percentage numeric(6, 2) not null default 0,
  passed boolean not null default false,
  pass_percentage integer not null default 35,
  answers jsonb not null default '{}'::jsonb,
  section_breakdown jsonb not null default '[]'::jsonb,
  question_evaluations jsonb not null default '[]'::jsonb,
  submitted_at timestamptz not null default now()
);

create index if not exists idx_it_exam_submissions_paper_submitted
  on public.it_exam_submissions (paper_id, submitted_at desc);

create index if not exists idx_it_exam_submissions_student
  on public.it_exam_submissions (student_id, submitted_at desc);

alter table public.it_exam_submissions enable row level security;
revoke all on table public.it_exam_submissions from public, anon;
grant select, insert, delete on table public.it_exam_submissions to authenticated;

drop policy if exists "Admins manage IT exam submissions" on public.it_exam_submissions;
create policy "Admins manage IT exam submissions"
  on public.it_exam_submissions
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Students read own IT exam submissions" on public.it_exam_submissions;
create policy "Students read own IT exam submissions"
  on public.it_exam_submissions
  for select
  to authenticated
  using (student_id = auth.uid() or public.is_admin());

drop policy if exists "Approved students insert own IT exam submissions" on public.it_exam_submissions;
create policy "Approved students insert own IT exam submissions"
  on public.it_exam_submissions
  for insert
  to authenticated
  with check (
    public.is_admin()
    or (
      public.is_approved_student()
      and student_id = auth.uid()
    )
  );

-- ============================================================================
-- 4. SAFE STUDENT RPC (Strips invigilator code, finish password & answer keys)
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
declare
  v_can_read boolean;
begin
  v_can_read := public.is_admin() or public.is_approved_student();
  if not v_can_read then
    return;
  end if;

  return query
  select
    p.paper_id,
    p.title,
    p.subtitle,
    p.board_title,
    p.exam_heading,
    p.board,
    p.class_name,
    p.subject,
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
    p.visible_to_students,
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
  where p.is_published = true
    and p.is_active = true
  order by p.updated_at desc;
end;
$$;

revoke all on function public.get_student_it_exam_papers() from public, anon;
grant execute on function public.get_student_it_exam_papers() to authenticated;

-- ============================================================================
-- 5. ADMIN RPCs: TOGGLE PUBLISH/ACTIVE & FETCH RESULTS FOR EXCEL
-- ============================================================================
create or replace function public.set_it_exam_paper_flags(
  p_paper_id text,
  p_is_published boolean default null,
  p_is_active boolean default null
)
returns public.it_exam_papers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.it_exam_papers;
begin
  if not public.is_admin() then
    raise exception 'Only admins can update IT exam visibility.';
  end if;

  update public.it_exam_papers
  set is_published = coalesce(p_is_published, is_published),
      status = case when coalesce(p_is_published, is_published) then 'published' else 'draft' end,
      is_active = coalesce(p_is_active, is_active),
      updated_at = now()
  where paper_id = p_paper_id
  returning * into v_row;

  if not found then
    raise exception 'Exam paper % not found.', p_paper_id;
  end if;

  return v_row;
end;
$$;

revoke all on function public.set_it_exam_paper_flags(text, boolean, boolean) from public, anon;
grant execute on function public.set_it_exam_paper_flags(text, boolean, boolean) to authenticated;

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
  if not (public.is_admin() or public.is_approved_student()) then
    return false;
  end if;
  return exists (
    select 1
    from public.it_exam_papers p
    where p.paper_id = p_paper_id
      and p.is_published = true
      and p.is_active = true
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
  if not (public.is_admin() or public.is_approved_student()) then
    return false;
  end if;
  return exists (
    select 1
    from public.it_exam_papers p
    where p.paper_id = p_paper_id
      and p.is_published = true
      and p.is_active = true
      and trim(coalesce(p.invigilator_password, '')) = trim(coalesce(p_password, ''))
      and trim(coalesce(p.invigilator_password, '')) <> ''
  );
end;
$$;

revoke all on function public.verify_it_exam_finish(text, text) from public, anon;
grant execute on function public.verify_it_exam_finish(text, text) to authenticated;

create or replace function public.get_admin_it_exam_results(
  p_paper_id text default null
)
returns table (
  attempt_id text,
  paper_id text,
  paper_title text,
  student_id uuid,
  student_name text,
  division text,
  roll_no text,
  seat_no text,
  stream text,
  marks_obtained numeric,
  total_marks numeric,
  percentage numeric,
  passed boolean,
  time_taken_seconds integer,
  submitted_at timestamptz
)
language plpgsql
security definer
stable
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can view all student IT exam results.';
  end if;

  return query
  select
    s.attempt_id,
    s.paper_id,
    s.paper_title,
    s.student_id,
    coalesce(nullif(trim(s.student_name), ''), nullif(trim(pr.full_name), ''), 'Student') as student_name,
    coalesce(nullif(trim(s.division), ''), nullif(trim(pr.division), ''), '-') as division,
    coalesce(nullif(trim(s.roll_no), ''), nullif(trim(pr.roll_no), ''), nullif(trim(s.seat_no), ''), '-') as roll_no,
    s.seat_no,
    s.stream,
    s.auto_graded_score as marks_obtained,
    case when s.auto_graded_max > 0 then s.auto_graded_max else s.total_paper_marks end as total_marks,
    s.percentage,
    s.passed,
    s.time_taken_seconds,
    s.submitted_at
  from public.it_exam_submissions s
  left join public.profiles pr on pr.id = s.student_id
  where (p_paper_id is null or trim(p_paper_id) = '' or s.paper_id = trim(p_paper_id))
  order by s.submitted_at desc;
end;
$$;

revoke all on function public.get_admin_it_exam_results(text) from public, anon;
grant execute on function public.get_admin_it_exam_results(text) to authenticated;

-- ============================================================================
-- 6. ALIGN public.mcq_tests READ POLICY FOR APPROVED STUDENTS
--    (Students see tests that are BOTH is_active = true AND is_published = true)
-- ============================================================================
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'mcq_tests'
  ) then
    alter table public.mcq_tests enable row level security;
    drop policy if exists "Approved students and admins can read mcq_tests" on public.mcq_tests;
    create policy "Approved students and admins can read mcq_tests"
      on public.mcq_tests
      for select
      to authenticated
      using (
        public.is_admin()
        or (
          public.is_approved_student()
          and coalesce(is_active, true) = true
          and coalesce(is_published, true) = true
        )
      );
  end if;
end $$;

commit;
