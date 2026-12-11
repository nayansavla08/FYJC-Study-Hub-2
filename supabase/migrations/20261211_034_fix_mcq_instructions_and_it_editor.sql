-- Phase 34 Migration: Fix MCQ Test Instructions Save/Fetch & Custom Tab Content Realtime Sync
-- Safe & Idempotent.

begin;

-- 1. Fix admin_save_mcq_test_instructions delete clause (pg_safeupdate requires WHERE)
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

  delete from public.mcq_test_instructions where true;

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

-- 2. Ensure all active/approved students + admins can always read latest MCQ test instructions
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
  v_can_student_read boolean := false;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not v_is_admin then
    v_can_student_read := public.is_approved_student()
      or exists (
        select 1
        from public.profiles p
        where p.id = auth.uid()
          and coalesce(p.is_blocked, false) = false
          and (
            lower(trim(coalesce(p.license_status, ''))) = 'activated'
            or lower(trim(coalesce(p.approval_status, ''))) = 'approved'
          )
      );

    if not v_can_student_read then
      raise exception 'Only approved students or administrators can read MCQ test instructions';
    end if;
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

-- 3. Align RLS policies on mcq_test_instructions & exam_portions
drop policy if exists "Authenticated read active mcq_test_instructions" on public.mcq_test_instructions;
create policy "Authenticated read active mcq_test_instructions"
  on public.mcq_test_instructions
  for select
  to authenticated
  using (
    public.is_admin()
    or (
      is_active = true
      and (
        public.is_approved_student()
        or exists (
          select 1
          from public.profiles p
          where p.id = auth.uid()
            and coalesce(p.is_blocked, false) = false
            and (
              lower(trim(coalesce(p.license_status, ''))) = 'activated'
              or lower(trim(coalesce(p.approval_status, ''))) = 'approved'
            )
        )
      )
    )
  );

drop policy if exists "Admins manage mcq_test_instructions" on public.mcq_test_instructions;
create policy "Admins manage mcq_test_instructions"
  on public.mcq_test_instructions
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Ensure exam_portions is readable by active/approved students (for IT Instructions & MCQ sentinel sync)
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'exam_portions'
  ) then
    drop policy if exists "Approved students read exam_portions" on public.exam_portions;
    create policy "Approved students read exam_portions"
      on public.exam_portions
      for select
      to authenticated
      using (
        public.is_admin()
        or public.is_approved_student()
        or exists (
          select 1
          from public.profiles p
          where p.id = auth.uid()
            and coalesce(p.is_blocked, false) = false
            and (
              lower(trim(coalesce(p.license_status, ''))) = 'activated'
              or lower(trim(coalesce(p.approval_status, ''))) = 'approved'
            )
        )
      );
  end if;
end
$$;

-- 4. Ensure Realtime publication is enabled on mcq_test_instructions and exam_portions
do $$
begin
  alter publication supabase_realtime add table public.mcq_test_instructions;
exception
  when duplicate_object then null;
  when undefined_object then null;
end
$$;

do $$
begin
  alter publication supabase_realtime add table public.exam_portions;
exception
  when duplicate_object then null;
  when undefined_object then null;
end
$$;

commit;

notify pgrst, 'reload schema';
