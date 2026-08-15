-- Folders: user-owned grouping for notes. Created before `notes` because
-- notes.folder_id references it.
create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  color text,
  created_at timestamptz not null default now()
);

create index if not exists folders_user_id_idx on public.folders (user_id);

alter table public.folders enable row level security;

-- Users can only see and manage their own folders.
create policy "folders_select_own" on public.folders
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "folders_insert_own" on public.folders
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "folders_update_own" on public.folders
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "folders_delete_own" on public.folders
  for delete
  to authenticated
  using (auth.uid() = user_id);
