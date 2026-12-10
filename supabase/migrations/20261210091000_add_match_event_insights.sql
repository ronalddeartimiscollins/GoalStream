alter table public.match_insights_cache drop constraint if exists match_insights_cache_data_type_check;
alter table public.match_insights_cache add constraint match_insights_cache_data_type_check check (data_type in ('events', 'lineups', 'statistics', 'predictions'));
