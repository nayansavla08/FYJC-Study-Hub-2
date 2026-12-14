-- Migration 042: Doubt Desk Permanent Chat History, Zero-Delete Protection & Strict 1-to-1 Privacy
-- Safe, Additive & Idempotent (Does NOT delete or modify any existing student_queries rows or attachments)

begin;

-- ============================================================================
-- 1. ENSURE student_queries ID SEQUENCE & STRUCTURED MULTI-REPLY COLUMN
-- ============================================================================
alter table if exists public.student_queries
  add column if not exists admin_replies jsonb not null default '[]'::jsonb;

do $$
declare
  v_is_identity text;
  v_default text;
begin
  if to_regclass('public.student_queries') is null then
    return;
  end if;

  select is_identity, column_default
  into v_is_identity, v_default
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'student_queries'
    and column_name = 'id';

  if coalesce(v_is_identity, 'NO') = 'NO' and v_default is null then
    create sequence if not exists public.student_queries_id_seq;
    perform setval(
      'public.student_queries_id_seq',
      coalesce((select max(id) from public.student_queries), 0) + 1,
      false
    );
    alter table public.student_queries
      alter column id set default nextval('public.student_queries_id_seq');
    alter sequence public.student_queries_id_seq owned by public.student_queries.id;
  end if;
end $$;

-- ============================================================================
-- 2. ZERO-DELETE ENFORCEMENT & STRICT 1-TO-1 RLS ON public.student_queries
-- ============================================================================
alter table public.student_queries enable row level security;

revoke all on table public.student_queries from public, anon;
revoke delete, truncate on table public.student_queries from public, anon, authenticated;
grant select, insert, update on table public.student_queries to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Remove all prior policies on public.student_queries (including any DELETE policies)
do $$
declare
  v_pol record;
begin
  for v_pol in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'student_queries'
  loop
    execute format('drop policy if exists %I on public.student_queries', v_pol.policyname);
  end loop;
end $$;

-- Strictly 1-to-1 visibility: ONLY the owning approved student OR Super Admin Nayan
create policy "Doubt desk 1-to-1 private select"
  on public.student_queries
  for select
  to authenticated
  using (
    public.is_registered_super_admin()
    or (
      student_id = auth.uid()
      and public.is_approved_student()
    )
  );

-- Only approved students can insert their own new message; replies cannot be spoofed on insert
create policy "Doubt desk approved students send"
  on public.student_queries
  for insert
  to authenticated
  with check (
    student_id = auth.uid()
    and public.is_approved_student()
    and coalesce(admin_reply, '') = ''
    and coalesce(admin_replies, '[]'::jsonb) = '[]'::jsonb
    and replied_at is null
    and admin_seen_at is null
    and reply_seen_at is null
    and admin_attachment_path is null
  );

-- Only Super Admin Nayan can append replies / mark seen via update
create policy "Doubt desk super admin reply update"
  on public.student_queries
  for update
  to authenticated
  using (public.is_registered_super_admin())
  with check (public.is_registered_super_admin());

-- ============================================================================
-- 3. PERMANENT TRIGGER: BLOCK ALL DELETES & PREVENT ERASING SAVED MESSAGES
-- ============================================================================
create or replace function public.protect_student_queries_permanence()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Doubt Desk messages are permanent and cannot be deleted';
  end if;

  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id
       or new.student_id is distinct from old.student_id
       or new.created_at is distinct from old.created_at then
      raise exception 'Doubt Desk message identity and timestamp cannot be altered';
    end if;

    if coalesce(trim(old.message), '') <> '' and coalesce(trim(new.message), '') = '' then
      raise exception 'Saved Doubt Desk student messages cannot be erased';
    end if;

    if old.student_attachment_path is not null
       and nullif(trim(coalesce(new.student_attachment_path, '')), '') is null then
      raise exception 'Saved Doubt Desk student attachments cannot be deleted';
    end if;

    if coalesce(trim(old.admin_reply), '') <> '' and coalesce(trim(new.admin_reply), '') = '' then
      raise exception 'Saved Doubt Desk replies cannot be erased';
    end if;

    if old.admin_attachment_path is not null
       and nullif(trim(coalesce(new.admin_attachment_path, '')), '') is null then
      raise exception 'Saved Doubt Desk admin attachments cannot be deleted';
    end if;

    if jsonb_typeof(coalesce(old.admin_replies, '[]'::jsonb)) = 'array'
       and jsonb_array_length(coalesce(old.admin_replies, '[]'::jsonb)) > 0 then
      if jsonb_typeof(coalesce(new.admin_replies, '[]'::jsonb)) <> 'array'
         or jsonb_array_length(coalesce(new.admin_replies, '[]'::jsonb))
            < jsonb_array_length(coalesce(old.admin_replies, '[]'::jsonb)) then
        raise exception 'Saved Doubt Desk reply history cannot be deleted or shortened';
      end if;
    end if;

    return new;
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_protect_student_queries_permanence on public.student_queries;
create trigger trg_protect_student_queries_permanence
  before update or delete on public.student_queries
  for each row
  execute function public.protect_student_queries_permanence();

-- Keep mark_query_reply_seen working for text, multi-reply, and attachment-only replies
create or replace function public.mark_query_reply_seen(
  p_query_id bigint
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.student_queries
  set reply_seen_at = coalesce(reply_seen_at, now())
  where id = p_query_id
    and student_id = auth.uid()
    and (
      coalesce(admin_reply, '') <> ''
      or admin_attachment_path is not null
      or jsonb_array_length(coalesce(admin_replies, '[]'::jsonb)) > 0
    );

  return true;
end;
$$;

revoke all on function public.mark_query_reply_seen(bigint) from public, anon;
grant execute on function public.mark_query_reply_seen(bigint) to authenticated, service_role;

-- ============================================================================
-- 4. STORAGE.OBJECTS STRICT 1-TO-1 ISOLATION & NO-DELETE FOR DOUBT ATTACHMENTS
-- ============================================================================
drop policy if exists "Approved students and admins read files" on storage.objects;
create policy "Approved students and admins read files"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id in ('fyfc-files', 'papers')
    and coalesce(name, '') not like 'doubt-desk/%'
    and (
      public.is_admin()
      or (
        public.is_approved_student()
        and coalesce(name, '') not like 'config/admin_audit_logs%'
      )
    )
  );

drop policy if exists "Doubt desk 1-to-1 attachment read" on storage.objects;
create policy "Doubt desk 1-to-1 attachment read"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id in ('fyfc-files', 'papers')
    and coalesce(name, '') like 'doubt-desk/%'
    and (
      public.is_registered_super_admin()
      or (
        public.is_approved_student()
        and (
          name like 'doubt-desk/attachments/' || auth.uid()::text || '/%'
          or exists (
            select 1
            from public.student_queries sq
            where sq.student_id = auth.uid()
              and (
                sq.student_attachment_path = name
                or sq.admin_attachment_path = name
                or coalesce(sq.message, '') like '%' || name || '%'
                or coalesce(sq.admin_reply, '') like '%' || name || '%'
              )
          )
        )
      )
    )
  );

drop policy if exists "Doubt desk approved students upload own attachments" on storage.objects;
create policy "Doubt desk approved students upload own attachments"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id in ('fyfc-files', 'papers')
    and public.is_approved_student()
    and coalesce(name, '') like 'doubt-desk/attachments/' || auth.uid()::text || '/%'
  );

drop policy if exists "Admins delete fyfc-files" on storage.objects;
create policy "Admins delete fyfc-files"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id in ('fyfc-files', 'papers')
    and public.is_admin()
    and coalesce(name, '') not like 'doubt-desk/%'
  );

-- Ensure student_queries remains active in supabase_realtime publication
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'student_queries'
     ) then
    alter publication supabase_realtime add table public.student_queries;
  end if;
exception
  when insufficient_privilege or undefined_object or duplicate_object then
    null;
end $$;

commit;

notify pgrst, 'reload schema';
