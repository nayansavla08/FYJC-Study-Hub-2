-- Phase 30 Migration: Founder's Signature (Supabase-Backed + Live Realtime Sync)
-- Stores complete Founder's Signature blocks, typography (font size, font style, bold, align, colour),
-- subtitle, and signature name so Admin edits sync immediately to Student dashboards.
-- Safe & Idempotent.

begin;

-- ============================================================================
-- 1. CREATE public.founders_signature TABLE
-- ============================================================================
create table if not exists public.founders_signature (
  id text primary key default 'default',
  config jsonb not null,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.founders_signature enable row level security;
revoke all on table public.founders_signature from public, anon;
grant select, insert, update, delete on table public.founders_signature to authenticated;

drop policy if exists "Authenticated read founders_signature" on public.founders_signature;
create policy "Authenticated read founders_signature"
  on public.founders_signature
  for select
  to authenticated
  using (
    public.is_admin()
    or public.is_approved_student()
  );

drop policy if exists "Admins manage founders_signature" on public.founders_signature;
create policy "Admins manage founders_signature"
  on public.founders_signature
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- 2. SEED EXACT DEFAULT CONTENT FROM FOUNDER SIGNATURE SPECIFICATION
-- ============================================================================
insert into public.founders_signature (id, config, updated_at)
values (
  'default',
  jsonb_build_object(
    'blocks', jsonb_build_array(
      jsonb_build_object(
        'id', 'fs_heading',
        'kind', 'heading',
        'text', 'A MESSAGE TO EVERY DREAMER',
        'color', 'auto',
        'fontStyle', 'display',
        'fontSize', 'md',
        'isBold', true,
        'align', 'center'
      ),
      jsonb_build_object(
        'id', 'fs_body',
        'kind', 'paragraph',
        'text', 'This journey started with one simple idea - to make learning easier for every student. No matter where you come from, what your background is, or how difficult things feel right now... Your dreams are valid. Your efforts matter. Your future is waiting for you.',
        'color', 'auto',
        'fontStyle', 'sans',
        'fontSize', 'md',
        'isBold', false,
        'align', 'center'
      ),
      jsonb_build_object(
        'id', 'fs_closing',
        'kind', 'closing',
        'text', E'YOU WERE BORN TO BECOME MORE\nTHAN WHAT THE WORLD EXPECTS OF YOU',
        'color', 'auto',
        'fontStyle', 'display',
        'fontSize', 'md',
        'isBold', true,
        'align', 'center'
      )
    ),
    'founderSubtitle', 'A Message from the Founder of FYJC Study Hub',
    'subtitleStyle', jsonb_build_object(
      'color', 'auto',
      'fontStyle', 'sans',
      'fontSize', 'md',
      'isBold', false,
      'align', 'center'
    ),
    'signatureName', 'Nayan Savla',
    'signatureStyle', jsonb_build_object(
      'color', 'auto',
      'fontStyle', 'signature',
      'fontSize', 'md',
      'isBold', false,
      'align', 'center'
    ),
    'showFingerprintIcon', true,
    'updatedAt', now()
  ),
  now()
)
on conflict (id) do nothing;

-- ============================================================================
-- 3. RPCs FOR FETCHING & SAVING FOUNDER'S SIGNATURE
-- ============================================================================
drop function if exists public.get_founders_signature();
create or replace function public.get_founders_signature()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_config jsonb;
begin
  if auth.uid() is null or (not public.is_admin() and not public.is_approved_student()) then
    raise exception 'Only approved students or administrators can read Founders Signature';
  end if;

  select f.config
  into v_config
  from public.founders_signature f
  where f.id = 'default'
  limit 1;

  return coalesce(v_config, '{}'::jsonb);
end;
$$;

revoke all on function public.get_founders_signature() from public, anon;
grant execute on function public.get_founders_signature() to authenticated, service_role;

drop function if exists public.admin_save_founders_signature(jsonb);
create or replace function public.admin_save_founders_signature(
  p_config jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_now timestamptz := now();
  v_payload jsonb;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only administrators can update Founders Signature';
  end if;

  if p_config is null or jsonb_typeof(p_config) <> 'object' then
    raise exception 'Invalid Founders Signature payload';
  end if;

  v_payload := p_config || jsonb_build_object('updatedAt', v_now);

  insert into public.founders_signature (id, config, updated_by, updated_at)
  values ('default', v_payload, auth.uid(), v_now)
  on conflict (id) do update
    set config = excluded.config,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at;

  return v_payload;
end;
$$;

revoke all on function public.admin_save_founders_signature(jsonb) from public, anon;
grant execute on function public.admin_save_founders_signature(jsonb) to authenticated, service_role;

-- Enable Supabase Realtime safely
do $$
begin
  alter publication supabase_realtime add table public.founders_signature;
exception
  when duplicate_object then null;
  when undefined_object then null;
end
$$;

commit;

notify pgrst, 'reload schema';
