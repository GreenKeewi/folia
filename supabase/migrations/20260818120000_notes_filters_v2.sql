-- Subjects: single-value-per-note classification, replacing the filtering
-- role tags used to play. One row per (user, label) so the finalize
-- pipeline can reuse an existing subject instead of minting near-duplicate
-- labels — see src/lib/finalize/pipeline.ts for how the pipeline is
-- steered toward reuse.
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null,
  created_at timestamptz not null default now()
);

create index if not exists subjects_user_id_idx on public.subjects (user_id);

-- A user shouldn't end up with two rows for the same label.
create unique index if not exists subjects_user_id_label_idx
  on public.subjects (user_id, label);

alter table public.subjects enable row level security;

create policy "subjects_select_own" on public.subjects
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "subjects_insert_own" on public.subjects
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "subjects_update_own" on public.subjects
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "subjects_delete_own" on public.subjects
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Notes: single subject per note (nullable — classification can fail or
-- be skipped, same as title/summary already can).
alter table public.notes
  add column if not exists subject_id uuid references public.subjects (id) on delete set null;

create index if not exists notes_subject_id_idx on public.notes (subject_id);

-- Unread/unlistened tracking: null until the note detail page is first
-- opened. Set once, guarded by a null-check in the app layer (see
-- src/lib/notes/queries.ts's markNoteOpened) — this column is not
-- trigger-maintained, unlike updated_at, because it must NOT be touched
-- by every update, only by the first open.
alter table public.notes
  add column if not exists opened_at timestamptz;
