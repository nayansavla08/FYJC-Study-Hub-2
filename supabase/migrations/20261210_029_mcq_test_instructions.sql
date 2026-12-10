-- Phase 29 Migration: Editable Online MCQ Test Instructions (Supabase-Backed)
-- Creates public.mcq_test_instructions (id, instruction_text, order, is_active) with RLS + RPCs
-- so Admin edits in "Online MCQ Test Instructions" reflect immediately in Student Start Test Popup.
-- Safe & Idempotent.

begin;

-- ============================================================================
-- 1. CREATE public.mcq_test_instructions TABLE
-- ============================================================================
create table if not exists public.mcq_test_instructions (
  id uuid primary key default gen_random_uuid(),
  row_type text not null default 'point' check (row_type in ('title', 'intro', 'summary', 'point')),
  instruction_text text not null,
  "order" integer not null default 1,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mcq_test_instructions_order_idx
  on public.mcq_test_instructions ("order", created_at);

alter table public.mcq_test_instructions enable row level security;
revoke all on table public.mcq_test_instructions from public, anon;
grant select, insert, update, delete on table public.mcq_test_instructions to authenticated;

drop policy if exists "Authenticated read active mcq_test_instructions" on public.mcq_test_instructions;
create policy "Authenticated read active mcq_test_instructions"
  on public.mcq_test_instructions
  for select
  to authenticated
  using (
    public.is_admin()
    or (is_active = true and public.is_approved_student())
  );

drop policy if exists "Admins manage mcq_test_instructions" on public.mcq_test_instructions;
create policy "Admins manage mcq_test_instructions"
  on public.mcq_test_instructions
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- 2. SEED DEFAULT START TEST POPUP CONTENT IF TABLE IS EMPTY
-- ============================================================================
do $$
begin
  if not exists (select 1 from public.mcq_test_instructions) then
    insert into public.mcq_test_instructions (row_type, instruction_text, "order", is_active)
    values
      ('title', 'Dear [Student Name],', -3, true),
      ('intro', 'You are about to start the test for [Chapter].', -2, true),
      ('summary', 'This test contains [Questions] Questions. You will be given [Minutes] Minutes to complete it. This test is of [Marks] Marks.', -1, true),
      ('point', 'This test can be attempted ONLY ONCE. One Attempt Only.', 1, true),
      ('point', 'Complete this test in ONE GO.', 2, true),
      ('point', 'If you Exit in between, your test will be AUTO-SAVED.', 3, true),
      ('point', 'You can skip a question. Skipped questions will be shown as Unattempted.', 4, true);
  end if;
end
$$;

-- ============================================================================
-- 3. RPCs FOR FETCHING & SAVING INSTRUCTIONS
-- ============================================================================
drop function if exists public.get_mcq_test_instructions();
create or replace function public.get_mcq_test_instructions()
returns table (
  id uuid,
  row_type text,
  instruction_text text,
  "order" integer,
  is_active boolean,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_is_admin boolean := public.is_admin();
begin
  if auth.uid() is null or (not v_is_admin and not public.is_approved_student()) then
    raise exception 'Only approved students or administrators can read MCQ test instructions';
  end if;

  return query
  select
    i.id,
    i.row_type,
    i.instruction_text,
    i."order",
    i.is_active,
    i.updated_at
  from public.mcq_test_instructions i
  where v_is_admin
     or i.row_type in ('title', 'intro', 'summary')
     or i.is_active = true
  order by i."order" asc, i.created_at asc, i.id asc;
end;
$$;

revoke all on function public.get_mcq_test_instructions() from public, anon;
grant execute on function public.get_mcq_test_instructions() to authenticated, service_role;

drop function if exists public.admin_save_mcq_test_instructions(jsonb);
create or replace function public.admin_save_mcq_test_instructions(
  p_rows jsonb
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_item jsonb;
  v_type text;
  v_text text;
  v_order integer;
  v_active boolean;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only administrators can update MCQ test instructions';
  end if;

  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Invalid instructions payload';
  end if;

  delete from public.mcq_test_instructions;

  for v_item in select * from jsonb_array_elements(p_rows)
  loop
    v_type := lower(trim(coalesce(v_item ->> 'row_type', 'point')));
    if v_type not in ('title', 'intro', 'summary', 'point') then
      v_type := 'point';
    end if;

    v_text := trim(coalesce(v_item ->> 'instruction_text', ''));
    if v_type = 'point' and v_text = '' then
      continue;
    end if;

    v_order := coalesce(nullif(v_item ->> 'order', '')::integer, 1);
    if v_type in ('title', 'intro', 'summary') then
      v_active := true;
    else
      v_active := coalesce((v_item ->> 'is_active')::boolean, true);
    end if;

    insert into public.mcq_test_instructions (
      row_type,
      instruction_text,
      "order",
      is_active,
      updated_at
    )
    values (
      v_type,
      v_text,
      v_order,
      v_active,
      now()
    );
  end loop;

  return true;
end;
$$;

revoke all on function public.admin_save_mcq_test_instructions(jsonb) from public, anon;
grant execute on function public.admin_save_mcq_test_instructions(jsonb) to authenticated, service_role;

-- Enable Supabase Realtime safely
do $$
begin
  alter publication supabase_realtime add table public.mcq_test_instructions;
exception
  when duplicate_object then null;
  when undefined_object then null;
end
$$;

commit;

notify pgrst, 'reload schema';
