-- Migration 053: EVS Project and Assignment Item Reordering (display_order)
-- Safe & Idempotent: Adds display_order column to public.evs_project_items
-- and an Admin-only atomic reorder RPC. Does NOT delete any data.

begin;

-- 1. Add display_order column if missing
alter table if exists public.evs_project_items
  add column if not exists display_order integer not null default 0;

-- 2. Backfill existing items in current newest-first order only when all are 0
do $$
declare
  v_nonzero integer := 0;
begin
  if to_regclass('public.evs_project_items') is not null then
    select count(*) into v_nonzero
    from public.evs_project_items
    where coalesce(display_order, 0) <> 0;

    if v_nonzero = 0 then
      with ranked as (
        select id, row_number() over (order by created_at desc, id asc) - 1 as rn
        from public.evs_project_items
      )
      update public.evs_project_items t
      set display_order = r.rn
      from ranked r
      where t.id = r.id;
    end if;
  end if;
end $$;

-- 3. Helpful index for fast ordered reads
create index if not exists idx_evs_project_items_display_order
  on public.evs_project_items (display_order asc, created_at desc);

-- 4. Admin-only atomic reorder RPC (Students can NEVER call this)
create or replace function public.admin_reorder_evs_items(
  p_ordered_ids text[]
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only Admin can reorder EVS items.';
  end if;

  if p_ordered_ids is null or array_length(p_ordered_ids, 1) is null then
    return jsonb_build_object('ok', true, 'updatedCount', 0);
  end if;

  with ord as (
    select trim(val) as item_id, (ord_pos - 1)::integer as new_order
    from unnest(p_ordered_ids) with ordinality as u(val, ord_pos)
    where val is not null and trim(val) <> ''
  )
  update public.evs_project_items t
  set display_order = ord.new_order,
      updated_at = now()
  from ord
  where t.id::text = ord.item_id;

  get diagnostics v_updated = row_count;

  return jsonb_build_object(
    'ok', true,
    'updatedCount', v_updated
  );
end;
$$;

revoke all on function public.admin_reorder_evs_items(text[]) from public, anon;
grant execute on function public.admin_reorder_evs_items(text[]) to authenticated;

-- 5. Ensure Realtime is enabled so Students receive reorder updates instantly
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'evs_project_items'
     ) then
    alter publication supabase_realtime add table public.evs_project_items;
  end if;
exception when others then
  null;
end $$;

commit;

notify pgrst, 'reload schema';
