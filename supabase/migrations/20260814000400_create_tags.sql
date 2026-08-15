-- Tags: free-form labels produced by the finalization pass (or added by the
-- user). One row per (note, label) rather than a text[] column, so tags can
-- be indexed, queried, and deduplicated with plain SQL.
create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.notes (id) on delete cascade,
  label text not null
);

create index if not exists tags_note_id_idx on public.tags (note_id);

-- A note shouldn't carry the same tag twice.
create unique index if not exists tags_note_id_label_idx
  on public.tags (note_id, label);

alter table public.tags enable row level security;

create policy "tags_select_own" on public.tags
  for select
  to authenticated
  using (
    exists (
      select 1 from public.notes
      where notes.id = tags.note_id
        and notes.user_id = auth.uid()
    )
  );

create policy "tags_insert_own" on public.tags
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.notes
      where notes.id = tags.note_id
        and notes.user_id = auth.uid()
    )
  );

create policy "tags_update_own" on public.tags
  for update
  to authenticated
  using (
    exists (
      select 1 from public.notes
      where notes.id = tags.note_id
        and notes.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.notes
      where notes.id = tags.note_id
        and notes.user_id = auth.uid()
    )
  );

create policy "tags_delete_own" on public.tags
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.notes
      where notes.id = tags.note_id
        and notes.user_id = auth.uid()
    )
  );
