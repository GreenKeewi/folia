create extension if not exists "pgcrypto";

create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  status text not null default 'pending' check (status in ('pending', 'invited', 'active')),
  created_at timestamptz not null default now(),
  invited_at timestamptz
);

create index if not exists waitlist_status_idx on public.waitlist (status);

alter table public.waitlist enable row level security;

-- No policies: the waitlist is written only by the service-role key from the
-- server, which bypasses RLS. Anon/authenticated clients get no access.
