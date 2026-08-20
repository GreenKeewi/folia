-- Hard-delete deadline for archived notes.
--
-- Computed at archive time from the user's retention setting at that
-- moment; not retroactively updated if the setting changes later.
-- NULL means "never auto-delete" (retention set to Never).
alter table public.notes
  add column if not exists scheduled_delete_at timestamptz;

-- Partial index: the sweep cron only scans rows that actually have a
-- deadline, so NULL (never-delete) rows never enter the scan.
create index if not exists notes_scheduled_delete_at_idx
  on public.notes (scheduled_delete_at)
  where scheduled_delete_at is not null;
