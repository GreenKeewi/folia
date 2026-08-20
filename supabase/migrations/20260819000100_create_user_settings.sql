-- Per-user settings. One row per user, created lazily on first save —
-- sign-up does NOT create one, so readers must default when the row is
-- missing. Own-row-only RLS like the rest of the schema; no delete policy
-- because a settings row is never user-deleted, only updated (the FK to
-- auth.users cascades when the account itself is deleted).
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  archive_retention_days integer not null default 30,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;

drop policy if exists "user_settings_select_own" on public.user_settings;
create policy "user_settings_select_own" on public.user_settings
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "user_settings_insert_own" on public.user_settings;
create policy "user_settings_insert_own" on public.user_settings
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "user_settings_update_own" on public.user_settings;
create policy "user_settings_update_own" on public.user_settings
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Keep `updated_at` current on every UPDATE, mirroring notes_set_updated_at.
create or replace function public.set_user_settings_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists user_settings_set_updated_at on public.user_settings;

create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row
  execute function public.set_user_settings_updated_at();
