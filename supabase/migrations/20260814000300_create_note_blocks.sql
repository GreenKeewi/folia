-- Note blocks: the ordered pieces that make up a note's body (transcript
-- chunks, to-dos, formulas, diagrams, summary, charts, flashcards).
-- `content` is jsonb because each block `type` has its own shape; validating
-- that shape is left to the application layer, not the database.
create table if not exists public.note_blocks (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.notes (id) on delete cascade,
  type text not null check (
    type in ('transcript', 'todo', 'formula', 'diagram', 'summary', 'chart', 'flashcard')
  ),
  content jsonb not null,
  "order" integer not null,
  timestamp_start numeric,
  timestamp_end numeric
);

create index if not exists note_blocks_note_id_idx on public.note_blocks (note_id);

-- Fast "give me this note's blocks in order" reads, which is the dominant
-- access pattern when rendering a note.
create index if not exists note_blocks_note_id_order_idx
  on public.note_blocks (note_id, "order");

alter table public.note_blocks enable row level security;

-- note_blocks has no user_id of its own; ownership is derived through the
-- parent note, so every policy joins back to notes.
create policy "note_blocks_select_own" on public.note_blocks
  for select
  to authenticated
  using (
    exists (
      select 1 from public.notes
      where notes.id = note_blocks.note_id
        and notes.user_id = auth.uid()
    )
  );

create policy "note_blocks_insert_own" on public.note_blocks
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.notes
      where notes.id = note_blocks.note_id
        and notes.user_id = auth.uid()
    )
  );

create policy "note_blocks_update_own" on public.note_blocks
  for update
  to authenticated
  using (
    exists (
      select 1 from public.notes
      where notes.id = note_blocks.note_id
        and notes.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.notes
      where notes.id = note_blocks.note_id
        and notes.user_id = auth.uid()
    )
  );

create policy "note_blocks_delete_own" on public.note_blocks
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.notes
      where notes.id = note_blocks.note_id
        and notes.user_id = auth.uid()
    )
  );

-- Full-text search over transcript content. Transcript text lives inside the
-- jsonb `content` blob (content->>'text') rather than in its own column, so
-- we index a generated tsvector derived from it. Restricting the expression
-- to type = 'transcript' rows keeps the index small and keeps to-do/formula
-- JSON out of prose search. Generated columns can't be conditional on other
-- columns in a case expression referencing NEW, so instead we use a partial
-- expression index directly on the jsonb text, which Postgres can still use
-- to accelerate `@@` queries scoped to transcript blocks.
create index if not exists note_blocks_transcript_fts_idx
  on public.note_blocks
  using gin (to_tsvector('english', coalesce(content ->> 'text', '')))
  where type = 'transcript';
