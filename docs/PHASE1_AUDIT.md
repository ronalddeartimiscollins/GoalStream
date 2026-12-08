# Phase 1 — Data Reliability & Production Hardening Audit

Audit date: 2026-12-08  
Scope: read-only Supabase inspection, GitHub source review, and Render build/metrics/log inspection.  
Football-provider requests made: **0**. Production database schema/data were not modified.

## Verified data baseline

| Area | Verified result |
|---|---:|
| Teams | 3,631 |
| Teams with API-Football ID | 2,955 (81.4%) |
| Teams without provider mapping | 676 (18.6%) |
| Competitions | 340 |
| Competitions with API-Football ID | 305 (89.7%) |
| Competitions without provider mapping | 35 (10.3%) |
| Matches | 1,488 |
| Matches with provider match ID | 1,488 (100%) |
| Matches with negative scores | 0 |
| Matches with same home/away team | 0 |
| Matches missing a competition row | 0 |
| Match events missing a parent match | 0 |

The 676 unmapped teams and 35 unmapped competitions are coverage gaps, not proof of bad mappings. Do not guess provider IDs; resolve only through verified, unambiguous identity matching. This audit did not call the football provider.

## Database observations

- Match lookup indexes exist for kickoff date, competition + kickoff, and status + kickoff.
- Team and competition provider IDs have partial unique indexes, preventing duplicate non-null provider IDs.
- Match events have both a full unique index and a partial unique index on (data_provider, provider_event_id). The full unique index appears to make the partial index redundant; confirm index usage and migration history before removing anything.
- matches.competition_id currently has no foreign-key constraint, although the current data check found zero orphaned competition references. A constraint needs a deliberate rollout and validation plan before production DDL.
- Existing nonnegative score constraints are marked NOT VALID; current data inspection found no negative scores. Validate them only after a separate production migration review.
- Public read policies are present for the football catalogue tables. Admin write policies exist and should receive a dedicated authorization review; this pass did not change RLS or roles.

## Production frontend observations

- The latest Render build succeeds and the service reports live.
- Vite reports a VideoPlayer chunk of about 600 KB raw / 188 KB gzip. It is already lazy-loaded from the Watch page and excluded from the PWA precache; preserve that separation.
- The main app entry and Supabase client are split into separate chunks. Establishing build budgets will prevent silent growth in the startup payload.
- The Schedule page refreshes database-backed fixtures every 60 seconds even when the browser tab is hidden. Phase 1 changes that polling behavior to pause while hidden and refresh on return only when the last successful snapshot is at least 60 seconds old.
- Render CPU/HTTP time-series returned no data for the queried interval; memory samples were approximately 47–82 MB. Do not infer a latency or CPU baseline from missing metrics.

## Changes in this Phase 1 PR

1. Pause the Schedule fixture refresh interval while the tab is hidden; refresh on return only when the last successful data load is stale (60 seconds or older).
2. Add CI build budgets for the initial JavaScript payload and the lazy secure video player chunk.
3. Assert the video player stays out of the initial HTML module preload set and the PWA service-worker precache.

## Explicitly not changed

- No API-Football request or provider sync was triggered.
- No Supabase production schema, table data, RLS policy, cron job, or Edge Function was modified.
- No Cloudflare Worker or production backup was changed.
- No paid service or plan was introduced.

## Follow-up items after this PR

1. Resolve provider identity for the 676 unmapped teams and 35 unmapped competitions using a verified mapping workflow; ambiguous matches remain unmapped.
2. Review duplicate match-event index usage and the missing matches.competition_id foreign key before proposing a separate migration.
3. Review RLS admin authorization predicates and test least-privilege access.
4. Collect real production request/latency metrics once the service has sufficient traffic and telemetry samples.
5. After the scheduled upcoming-fixture sync runs, compare actual imported coverage with provider-returned fixtures without making extra API calls.
