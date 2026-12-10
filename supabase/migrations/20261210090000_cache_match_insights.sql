create table if not exists public.match_insights_cache (
  match_id text not null references public.matches(id) on delete cascade,
  data_type text not null check (data_type in ('lineups', 'statistics', 'predictions')),
  payload jsonb not null,
  data_provider text not null default 'API-Football',
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (match_id, data_type)
);
create index if not exists match_insights_cache_expires_at_idx on public.match_insights_cache (expires_at);
alter table public.match_insights_cache enable row level security;
revoke all on table public.match_insights_cache from anon, authenticated;
grant all on table public.match_insights_cache to service_role;
