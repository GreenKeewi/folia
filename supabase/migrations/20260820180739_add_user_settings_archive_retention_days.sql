-- Remote's user_settings table had already diverged from this repo's
-- 20260819000100 migration (columns archive_purge_days /
-- auto_archive_empty_drafts instead of archive_retention_days), so the
-- create-table-if-not-exists in that migration was a no-op and the column
-- the app actually reads/writes never existed. Add it additively; the
-- unrecognized extra columns are left alone since nothing in this repo
-- references them.
alter table public.user_settings
  add column if not exists archive_retention_days integer not null default 30;
