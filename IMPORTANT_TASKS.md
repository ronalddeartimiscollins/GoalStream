# IMPORTANT TASKS — GoalStream

GoalStream will be built in stages. The immediate product focus is **Live Scores and Football Information**. Live Streaming is deliberately postponed until the final phase.

## P0 / P1 — Production release and Premium Match Centre (CURRENT PRIORITY)

### Production release approval
- [x] Owner approved release changes to `main` and the Cloudflare production Worker on 2026-12-05.
- [ ] Complete CI, Playwright click-through, security review, and release/rollback checks before merging.
- [ ] Deploy the corrected `sync-football` Edge Function only after confirming the current API budget and validating its exact source against the deployed version.
- [ ] Keep database migrations/schema changes on hold until the missing applied migration history is recovered and reconciled.

### Premium Match Centre — P1
- [x] Premium score hero, team crests, status, match information, event timeline and responsive layout implemented on the release branch.
- [x] Accessible match-card labels and live score announcements.
- [x] Playwright click-through test: Home → correct live match → tabs/timeline → Back → second match, with stale-score guard.
- [x] Automated responsive checks at 320, 360, 375, 390, 430, 768 and 844px landscape viewports using isolated mock Supabase data.
- [ ] Verify the real data path after the scheduled sync Edge Function is safely deployed; current production data still has stale live statuses and no upcoming fixtures.
- [ ] Complete visual QA on the latest deployed preview and on real iOS/Android devices.
- [ ] Integrate verified lineup, H2H, prediction and match-statistics sources; keep unavailable states until then.

## Phase 1 — Live Scores & Match Centre

### Foundation completed
- [x] Add home/away score fields, elapsed minute, provider IDs and sync timestamps to the matches table
- [x] Create match_events table for goals, cards, substitutions and match incidents, with public read and admin-only management

### Remaining work
- [ ] Automatically updated live match scores
- [ ] Upcoming matches
- [ ] Finished matches and results
- [ ] Accurate match schedules with local time display
- [ ] Match details
- [ ] Match events: goals, red cards, yellow cards and substitutions

## Phase 2 — Football Data
- [ ] Global leagues and competitions, including Myanmar leagues
- [ ] Correct team-to-league relationships
- [ ] League standings
- [ ] Team profiles
- [ ] Player information
- [ ] Match statistics

## Phase 3 — User Accounts
- [ ] User registration and sign-in
- [ ] User profiles
- [ ] Favourite teams and leagues
- [ ] Match and team notifications

## Phase 4 — Premium System
- [ ] Premium membership
- [ ] Subscription management
- [ ] Payment integration
- [ ] Premium features and access controls

## Phase 5 — Live Streaming (FINAL PRODUCT PHASE)
- [ ] Integrate legally authorised live streams only
- [ ] Live match video player
- [ ] Confirm streaming rights and territory availability, including Myanmar
- [ ] Define free and Premium streaming options

## Final Quality & Reliability
- [ ] Optimise mobile experience
- [ ] Improve loading speed
- [ ] Fix bugs and handle errors
- [ ] Security and reliability checks

## Working rules
- Build and verify each phase before moving to the next.
- Do not start Live Streaming implementation until the earlier phases are complete.
- Do not add unauthorised or scraped streaming links.
- Prefer automated, reliable data updates over manual score entry.

## Production status update — 2026-12-05 16:16 UTC
- [x] PR #3 merged into main: mobile responsiveness, premium Match Centre, Admin/data hardening, Playwright QA and PWA lazy-player precache fix.
- [x] PR #4 merged into main: restore the previously working API-Football live=all sync and correct INT as in-play.
- [x] Production sync-football Edge Function version 20 deployed with the restored live=all path. Existing two-hour cron cadence is unchanged.
- [ ] Cloudflare Production Worker release is not yet deployed: Cloudflare Workers Builds has two main-branch builds queued; current production Worker version remains 25. Do not claim the new UI is live until a build completes and the deployed version is verified.
- [ ] Verify the next scheduled sync at 18:00 UTC; do not manually invoke API-Football again today. App request usage is 22/25 for 2026-12-05.
- [ ] Build a low-cost upcoming-fixture plan around date + status filters. API-Football Free rejects season=2026 and the Last parameter; a date=today request returned 546 WORKER_RESOURCE_LIMIT after about 38.6 seconds while processing a large global slate. Do not add daily schedule jobs until a filtered request is tested after the quota reset and function processing is optimized.
- [ ] The date=today attempt partially populated today's results/statuses, but upcoming_7d remains 0. The live=all function does not supply a future schedule or reconcile every finished match.
- [ ] Evaluate a verified alternative football data source or obtain explicit approval for a provider plan with current-season/range access. No paid plan or service has been purchased.
- [ ] Keep schema/migration work blocked until the eight missing applied migration definitions and the untracked user_roles history are reconciled. The user_roles SQL reference is now outside supabase/migrations.
