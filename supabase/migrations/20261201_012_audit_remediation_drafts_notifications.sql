-- Audit Remediation Migration: Soft Holiday Withdrawal, Admin Content Drafts,
-- Targeted Clickable Announcements, Per-Student Read Tracking, and MCQ Reset Sync.
-- Safe & Idempotent. Reversible via 20261201_012_audit_remediation_drafts_notifications.rollback.sql

begin;

-- ============================================================================
-- 1. HOLIDAY WITHDRAWAL & RESTORE (REPLACES PERMANENT DELETE)
-- ============================================================================
alter table public.holidays
  add column if not exists is_withdrawn boolean not null default false,
  add column if not exists status text not null default 'active';

update public.holidays
set is_withdrawn = false,
    status = 'active'
where is_withdrawn is null
   or status is null
   or trim(status) = '';

create index if not exists holidays_is_withdrawn_idx
  on public.holidays (is_withdrawn);

grant usage on schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

alter table public.holidays enable row level security;
revoke all on table public.holidays from public, anon;
grant select, insert, update, delete on table public.holidays to authenticated;

drop policy if exists "Approved students and admins can read holidays" on public.holidays;
drop policy if exists "Approved students view active holidays" on public.holidays;
drop policy if exists "Admins manage holidays" on public.holidays;

create policy "Admins manage holidays"
  on public.holidays
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Approved students view active holidays"
  on public.holidays
  for select
  to authenticated
  using (
    coalesce(is_withdrawn, false) = false
    and coalesce(lower(trim(status)), 'active') <> 'withdrawn'
    and public.is_approved_student()
  );

-- ============================================================================
-- 2. ADMIN-ONLY CONTENT DRAFTS TABLE
-- ============================================================================
create table if not exists public.content_drafts (
  id uuid primary key default gen_random_uuid(),
  section_type text not null,
  section_label text not null default '',
  subject_id text,
  subject_name text,
  title text not null default '',
  content text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  announcement_message text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists content_drafts_updated_at_idx
  on public.content_drafts (updated_at desc);

alter table public.content_drafts enable row level security;
revoke all on table public.content_drafts from public, anon;
grant select, insert, update, delete on table public.content_drafts to authenticated;

drop policy if exists "Admins manage content drafts" on public.content_drafts;
create policy "Admins manage content drafts"
  on public.content_drafts
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- 3. ANNOUNCEMENTS TARGET METADATA & APPROVED-STUDENT BROADCAST VISIBILITY
-- ============================================================================
alter table public.announcements
  add column if not exists title text,
  add column if not exists subject_name text,
  add column if not exists target_tab text,
  add column if not exists target_subject_id text;

alter table public.announcements enable row level security;
revoke all on table public.announcements from public, anon;
grant select, insert, update, delete on table public.announcements to authenticated;

drop policy if exists "Admins manage announcements" on public.announcements;
drop policy if exists "Approved students view approved announcements" on public.announcements;

create policy "Admins manage announcements"
  on public.announcements
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Approved students view approved announcements"
  on public.announcements
  for select
  to authenticated
  using (
    lower(trim(coalesce(status, ''))) = 'approved'
    and public.is_approved_student()
  );

-- ============================================================================
-- 3B. ENSURE GRANTS & RLS ON RULES_REGULATIONS AND INSIDER_NEWS
-- ============================================================================
alter table public.rules_regulations enable row level security;
revoke all on table public.rules_regulations from public, anon;
grant select, insert, update, delete on table public.rules_regulations to authenticated;

drop policy if exists "Admins manage rules" on public.rules_regulations;
drop policy if exists "Approved students and admins can read rules" on public.rules_regulations;
create policy "Admins manage rules"
  on public.rules_regulations
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Approved students and admins can read rules"
  on public.rules_regulations
  for select
  to authenticated
  using (public.is_admin() or public.is_approved_student());

alter table public.insider_news enable row level security;
revoke all on table public.insider_news from public, anon;
grant select, insert, update, delete on table public.insider_news to authenticated;

drop policy if exists "Admins manage insider news" on public.insider_news;
drop policy if exists "Completed approved students view insider news" on public.insider_news;
create policy "Admins manage insider news"
  on public.insider_news
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Completed approved students view insider news"
  on public.insider_news
  for select
  to authenticated
  using (
    public.is_admin()
    or (
      coalesce(is_deleted, false) = false
      and public.is_approved_student()
    )
  );

-- ============================================================================
-- 4. PER-STUDENT ANNOUNCEMENT READ TRACKING
-- ============================================================================
do $$
declare
  v_ann_id_type text;
begin
  select format_type(a.atttypid, a.atttypmod)
  into v_ann_id_type
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname = 'announcements'
    and a.attname = 'id'
    and a.attnum > 0
    and not a.attisdropped;

  if v_ann_id_type is null then
    raise exception 'Column public.announcements.id was not found';
  end if;

  execute format(
    $sql$
      create table if not exists public.announcement_reads (
        id uuid primary key default gen_random_uuid(),
        announcement_id %s not null references public.announcements(id) on delete cascade,
        student_id uuid not null references auth.users(id) on delete cascade,
        read_at timestamptz not null default now(),
        constraint announcement_reads_unique_student unique (announcement_id, student_id)
      )
    $sql$,
    v_ann_id_type
  );
end $$;

create index if not exists announcement_reads_student_idx
  on public.announcement_reads (student_id, read_at desc);

alter table public.announcement_reads enable row level security;
revoke all on table public.announcement_reads from public, anon;
grant select, insert, update on table public.announcement_reads to authenticated;

drop policy if exists "Students read own announcement reads" on public.announcement_reads;
create policy "Students read own announcement reads"
  on public.announcement_reads
  for select
  to authenticated
  using (
    public.is_admin()
    or (student_id = auth.uid() and public.is_approved_student())
  );

drop policy if exists "Approved students insert own announcement reads" on public.announcement_reads;
create policy "Approved students insert own announcement reads"
  on public.announcement_reads
  for insert
  to authenticated
  with check (
    student_id = auth.uid()
    and public.is_approved_student()
  );

drop policy if exists "Approved students update own announcement reads" on public.announcement_reads;
create policy "Approved students update own announcement reads"
  on public.announcement_reads
  for update
  to authenticated
  using (
    student_id = auth.uid()
    and public.is_approved_student()
  )
  with check (
    student_id = auth.uid()
    and public.is_approved_student()
  );

-- ============================================================================
-- 5. SUPER ADMIN MCQ ATTEMPT RESET (CLEARS BOTH mcq_results & mcq_test_attempts)
-- ============================================================================
create or replace function public.reset_mcq_test_attempt(
  p_student_id uuid,
  p_subject_id text,
  p_test_key text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_norm_subject text := coalesce(nullif(public.normalize_subject_key(p_subject_id), ''), 'general');
  v_clean_key text := trim(coalesce(p_test_key, ''));
begin
  if auth.uid() is null or not public.is_registered_super_admin() then
    raise exception 'Only the Super Admin can reset student MCQ attempts';
  end if;

  delete from public.mcq_results
  where student_id = p_student_id
    and test_key = v_clean_key
    and (
      v_norm_subject = 'general'
      or public.normalize_subject_key(subject_id) = v_norm_subject
    );

  delete from public.mcq_test_attempts
  where student_id = p_student_id
    and test_key = v_clean_key
    and (
      v_norm_subject = 'general'
      or public.normalize_subject_key(subject_id) = v_norm_subject
    );

  return true;
end;
$$;

revoke all on function public.reset_mcq_test_attempt(uuid, text, text) from public, anon;
grant execute on function public.reset_mcq_test_attempt(uuid, text, text) to authenticated, service_role;

-- ============================================================================
-- 6. REALTIME PUBLICATION ADDITIONS (IDEMPOTENT)
-- ============================================================================
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'content_drafts',
    'announcement_reads',
    'examination_timetables',
    'exam_portions',
    'mcq_results'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    exception
      when duplicate_object then null;
      when undefined_object then null;
      when undefined_table then null;
    end;
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';
