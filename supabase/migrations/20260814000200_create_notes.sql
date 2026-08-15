-- Notes: the top-level record produced by a recording session. `folder_id`
-- is nullable — a note can sit "unfiled" outside any folder.
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  folder_id uuid references public.folders (id) on delete set null,
  duration_seconds integer,
  audio_url text,
  -- Generated tsvector over the title only. Transcript prose lives in
  -- note_blocks (see that migration for the matching GIN index there);
  -- combining both into one search requires a join, which the app layer
  -- does by querying notes and note_blocks separately and unioning ranked
  -- results, rather than trying to denormalize transcript text onto notes.
  title_search tsvector generated always as (
    to_tsvector('english', coalesce(title, ''))
  ) stored
);

create index if not exists notes_user_id_idx on public.notes (user_id);
create index if not exists notes_folder_id_idx on public.notes (folder_id);
create index if not exists notes_title_search_idx on public.notes using gin (title_search);

alter table public.notes enable row level security;

create policy "notes_select_own" on public.notes
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "notes_insert_own" on public.notes
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "notes_update_own" on public.notes
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "notes_delete_own" on public.notes
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Keep `updated_at` current on every UPDATE without relying on the client to
-- set it. `security definer` isn't needed here since this only touches the
-- row already being written by the owning user under RLS.
create or replace function public.set_notes_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists notes_set_updated_at on public.notes;

create trigger notes_set_updated_at
  before update on public.notes
  for each row
  execute function public.set_notes_updated_at();
