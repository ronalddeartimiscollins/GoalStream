-- Private audit/review queue for provider-to-GoalStream identity resolution.
-- Browser roles cannot read or mutate this table; the admin Edge Function uses service_role.
create table if not exists public.team_mapping_reviews (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('team','competition')),
  provider_entity_id bigint not null check (provider_entity_id > 0),
  provider_name text not null,
  provider_country text,
  candidate_goalstream_ids text[] not null default '{}',
  matched_goalstream_id text,
  source_fixture_ids text[] not null default '{}',
  status text not null default 'pending'
    check (status in ('pending','auto_mapped','approved','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid,
  unique (entity_type, provider_entity_id)
);

create index if not exists team_mapping_reviews_status_updated_idx
  on public.team_mapping_reviews (status, updated_at desc);

alter table public.team_mapping_reviews enable row level security;
revoke all on table public.team_mapping_reviews from public, anon, authenticated;
grant all on table public.team_mapping_reviews to service_role;
