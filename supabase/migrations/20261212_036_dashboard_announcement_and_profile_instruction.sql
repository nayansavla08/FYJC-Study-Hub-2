-- Migration 036: Portal Content Blocks for Admin "Dashboard Announcement" & Editable "My Profile Important Instruction"
-- Safe, Additive & Idempotent

begin;

-- 1. Dedicated RLS-protected table for Admin-controlled UI content blocks
--    Readable by ALL non-blocked authenticated users (including pending-profile students on My Profile)
--    Writable ONLY by Admin / Super Admin
create table if not exists public.portal_content_blocks (
  key text primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

grant select, insert, update, delete on table public.portal_content_blocks to authenticated;

alter table public.portal_content_blocks enable row level security;

drop policy if exists "Authenticated non-blocked users read portal_content_blocks" on public.portal_content_blocks;
create policy "Authenticated non-blocked users read portal_content_blocks"
  on public.portal_content_blocks
  for select
  to authenticated
  using (
    auth.uid() is not null
    and (
      public.is_admin()
      or not exists (
        select 1
        from public.profiles p
        where p.id = auth.uid()
          and coalesce(p.is_blocked, false) = true
      )
    )
  );

drop policy if exists "Admins manage portal_content_blocks" on public.portal_content_blocks;
create policy "Admins manage portal_content_blocks"
  on public.portal_content_blocks
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 2. Seed initial Important Instruction block idempotently (does not overwrite Admin edits/deletes)
insert into public.portal_content_blocks (key, payload, updated_at)
values (
  'profile_important_instruction',
  jsonb_build_object(
    'text', 'IMPORTANT INSTRUCTION: Please Fill All Details Carefully And Correctly. Check Your Name, Surname, Division, Roll Number, And Mobile Number Properly Before Saving. Once You Click Save, You Will NOT Be Able To Change It Again. This Data Will Be Used For Your Result, Attendance, And All Official Records.',
    'isPublished', true,
    'isDeleted', false,
    'updatedAt', now()
  ),
  now()
)
on conflict (key) do nothing;

-- 3. Seed empty Dashboard Announcement block idempotently (Admin publishes when ready)
insert into public.portal_content_blocks (key, payload, updated_at)
values (
  'dashboard_announcement',
  jsonb_build_object(
    'items', '[]'::jsonb,
    'updatedAt', ''
  ),
  now()
)
on conflict (key) do nothing;

-- 4. Enable Realtime updates for live instant reflection to all Students
do $$
begin
  alter publication supabase_realtime add table public.portal_content_blocks;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

commit;

notify pgrst, 'reload schema';
