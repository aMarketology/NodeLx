-- Run once in the NODELKX Supabase project.
-- Page content is private. The NodeLkx server reads and writes it with the
-- service-role key. Browsers never touch this table.
--
-- site_id is the NodeLkx site id (for example "modernparking-staging").
-- page_key is the content file key without ".json" (for example "home").
-- Re-running this script does not overwrite existing rows.

create table if not exists public.nodelx_page_content (
  site_id text not null,
  page_key text not null,
  content jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (site_id, page_key)
);

alter table public.nodelx_page_content enable row level security;
revoke all on public.nodelx_page_content from anon, authenticated;

-- Service-role access bypasses RLS. No public policies are created.
