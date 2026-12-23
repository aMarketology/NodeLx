-- Austin-Web LKX — Per-Client Site Access & Role Scoping
-- Run in Supabase SQL Editor (idempotent)

create table if not exists public.user_site_access (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  site_id text not null,
  role text not null default 'client' check (role in ('super_admin', 'client')),
  capabilities jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_site_access_user_site_unique unique (user_id, site_id)
);

-- Index foreign key and lookup columns
create index if not exists idx_user_site_access_user_id on public.user_site_access (user_id);
create index if not exists idx_user_site_access_site_id on public.user_site_access (site_id);

-- Strict Row-Level Security
alter table public.user_site_access enable row level security;

drop policy if exists "Users can read their own site access" on public.user_site_access;
create policy "Users can read their own site access"
  on public.user_site_access
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Only service_role (NodeLKX server) can insert/update/delete assignments.
