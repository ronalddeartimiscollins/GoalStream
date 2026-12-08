create table if not exists public.h2h_cache (
  home_team_id text not null,
  away_team_id text not null,
  payload jsonb not null,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint h2h_cache_distinct_teams check (home_team_id < away_team_id),
  primary key (home_team_id, away_team_id)
);

create index if not exists h2h_cache_expires_at_idx
  on public.h2h_cache (expires_at);

alter table public.h2h_cache enable row level security;
revoke all on table public.h2h_cache from anon, authenticated;
grant all on table public.h2h_cache to service_role;
