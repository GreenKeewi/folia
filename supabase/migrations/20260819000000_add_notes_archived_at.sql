-- Adds soft-archive state to notes. NULL = active, set = archived. Auto-
-- delete scheduling is added in a later migration but reads this column.
alter table public.notes
  add column if not exists archived_at timestamptz;

create index if not exists notes_archived_at_idx
  on public.notes (archived_at);
