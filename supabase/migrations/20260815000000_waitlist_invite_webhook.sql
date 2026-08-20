-- Enable pg_net for outbound HTTP calls from Postgres triggers.
create extension if not exists pg_net;

-- Tracks whether the invite email has gone out, so the trigger below is
-- idempotent even if it somehow fires more than once for the same row.
alter table public.waitlist
  add column if not exists invite_email_sent_at timestamptz;

-- Trigger machinery lives in a schema that is never exposed via the Data
-- API (unlike `public`), so this function/table can't become an
-- anon-callable RPC endpoint or readable table by accident.
create schema if not exists internal;

-- Per-environment config (webhook URL + shared secret) for the trigger
-- below. Deliberately a table, not `alter database ... set app.*` --
-- Supabase's managed Postgres denies custom GUCs at the database level
-- ("permission denied to set parameter"). Update via plain SQL when
-- swapping environments (e.g. localhost/ngrok -> Vercel):
--   update internal.config set value = '<url>' where key = 'waitlist_invite_webhook_url';
create table if not exists internal.config (
  key text primary key,
  value text not null
);

-- The trigger function below reads this table under whichever role
-- performs the UPDATE on public.waitlist -- service_role for app writes,
-- postgres (which bypasses grants entirely) for dashboard edits. Schema
-- USAGE isn't granted by default on a newly created schema, and without it
-- every update to waitlist (not just status changes) fails with
-- "permission denied for schema internal". Deliberately NOT granted to
-- anon/authenticated -- they have no business reading webhook config.
grant usage on schema internal to service_role;
grant select on internal.config to service_role;

-- Fires the app's /api/webhooks/waitlist-invited endpoint whenever a
-- waitlist row's status transitions to "invited" -- including edits made
-- directly in the Supabase dashboard, not just through the app.
create or replace function internal.notify_waitlist_invited()
returns trigger
language plpgsql
as $$
declare
  webhook_url text;
  webhook_secret text;
begin
  select value into webhook_url from internal.config where key = 'waitlist_invite_webhook_url';
  select value into webhook_secret from internal.config where key = 'waitlist_invite_webhook_secret';

  if new.status = 'invited'
     and coalesce(old.status, '') is distinct from 'invited'
     and new.invite_email_sent_at is null
     and webhook_url is not null
     and webhook_secret is not null
  then
    perform net.http_post(
      url := webhook_url,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-webhook-secret', webhook_secret
      ),
      body := jsonb_build_object('record', jsonb_build_object('id', new.id, 'email', new.email))
    );
  end if;

  return new;
end;
$$;

drop trigger if exists waitlist_invited_notify on public.waitlist;
create trigger waitlist_invited_notify
  after update on public.waitlist
  for each row
  execute function internal.notify_waitlist_invited();
