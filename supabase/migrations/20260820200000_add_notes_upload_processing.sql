-- Adds "processing" and "failed" states to notes.status so uploaded audio
-- can show a live processing state and a recoverable failure state, and adds
-- a column to hold the failure's human-readable message for that state.
alter table public.notes
  drop constraint notes_status_check;

alter table public.notes
  add constraint notes_status_check
  check (status in ('draft', 'active', 'empty', 'archived', 'processing', 'failed'));

alter table public.notes
  add column processing_error text;
