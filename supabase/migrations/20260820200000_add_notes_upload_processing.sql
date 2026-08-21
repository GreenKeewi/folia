-- Adds "processing" and "failed" states to notes.status so uploaded audio
-- can show a live processing state and a recoverable failure state, and adds
-- a column to hold the failure's human-readable message for that state.
--
-- Self-contained + idempotent: `notes.status` was originally applied to the
-- live database outside the migration ledger, so a fresh environment replaying
-- these files has no status column and no notes_status_check constraint yet.
-- Create the column if missing (existing notes backfill to 'active', the
-- terminal state of both the live-recording and upload finalize flows), then
-- (re)create the check constraint with the full status set. `drop constraint
-- if exists` is a no-op on fresh replay and replaces the narrower live
-- constraint otherwise. Same `if not exists` convention as every other
-- migration in this repo (see 20260819000100, 20260818120000).
alter table public.notes
  add column if not exists status text not null default 'active';

alter table public.notes
  drop constraint if exists notes_status_check;

alter table public.notes
  add constraint notes_status_check
  check (status in ('draft', 'active', 'empty', 'archived', 'processing', 'failed'));

alter table public.notes
  add column if not exists processing_error text;
