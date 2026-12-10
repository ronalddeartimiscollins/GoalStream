create unique index if not exists match_events_provider_event_unique on public.match_events (match_id, data_provider, provider_event_id);
