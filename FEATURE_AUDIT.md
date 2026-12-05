# GoalStream feature audit

Date: 2026-12-05  
Repository: `ronalddeartimiscollins/GoalStream`  
Working branch: `feat/product-feature-audit`  
Audit type: source-level end-to-end architecture review. Runtime integration tests are tracked separately; no production data or services were changed.

## Executive summary

The mobile layout has already passed the seven-viewport smoke workflow, and the user reports the Render test site looks good on a physical phone. The application shell and most feature screens exist, but several important product capabilities are intentionally incomplete or still need live integration verification. GoalStream is not yet ready to claim full streaming, payment, or match-centre functionality.

## Feature status

| Area | Source-level status | Remaining verification |
|---|---|---|
| Home and navigation | Implemented: Home, Watch, Schedule, News, Profile; League Directory is reachable from Home | Check all navigation transitions and browser history/accessibility in E2E |
| Live Scores | Supabase-backed match, team, competition and event queries; refresh button and 60-second polling. Refresh requests now abort an older in-flight request, and component unmount aborts the active request. | Verify real provider ingestion, freshness, timezone boundaries, stale/error handling and query permissions |
| Match Centre | Overview and match-event timeline use stored data | Line Up, H2H, Prediction and Stats are explicit unavailable placeholders; connect verified data sources before presenting them as complete |
| Watch / HLS | Rights-filtered event parsing and HLS/native player are implemented | Worker currently returns an empty schedule and 404 for playback; authorised rights-reviewed backend is a release blocker |
| Schedule | Reuses Live Scores with date and status filters | Test date edges, Myanmar Time display, refresh and long-running polling |
| Football News | ESPN public endpoint with response validation, HTTPS-only article/image URLs, loading/error/empty/retry states | External provider availability, CORS and schema changes need runtime monitoring |
| Profile / Auth | Supabase email/password session handling, role lookup and sign-out | Test expired/refresh sessions, failed role lookup, cross-account transitions and unauthorized access |
| Admin Dashboard | Supabase-backed teams/matches/competitions, sync tools, delete confirmation and team-reference guard | CRUD spans multiple requests and is not transactional; test partial failures, concurrent edits, RLS denial and rollback behavior |
| Premium Dashboard | Trusted Edge Function checks signed-in user, approved admin email and database admin role; plan and role administration UI exists | Payment provider is not connected; paid checkout, webhook verification and trustworthy revenue reporting are not implemented |
| League Directory | Local competition catalogue, search/region filtering, team listing and optional ESPN logo discovery | Confirm catalogue completeness expectations, provider fallback and directory data consistency |

## Findings by priority

### P1 — release-blocking product gaps

1. **Authorised streaming backend is absent.** The Worker deliberately returns `{ events: [] }` for `GET /api/streams` and 404 for playback. This is a safe fail-closed state, not a defect to bypass. Implement only after written Myanmar-territory broadcast rights and a trusted playback provider are available.
2. **Payment provider is not connected.** The Premium Edge Function reports `paymentProviderConnected: false`. Do not activate paid subscriptions or describe dashboard revenue as collected revenue until provider checkout, signed webhook verification, idempotency and reconciliation exist.

3. **Match Centre data panels are unfinished.** Line Up, H2H, Prediction and Stats currently render explicit unavailable/coming-soon messages. Do not populate them with guessed data.
4. **Admin writes are not atomic.** `src/adminStore.ts` performs upserts across multiple tables and then per-row deletes. A mid-operation failure can leave a partially applied change. The next architectural improvement should be a trusted transactional server-side operation (for example, a reviewed database RPC) with audit logging and tests; do not improvise a schema migration against production.

### P2 — reliability and quality work

5. **Live-score freshness is not proven end-to-end.** The UI polls the database every 60 seconds, but that alone does not ensure the upstream football provider is syncing at an appropriate cadence. The repository contains the sync Edge Function but no tracked cron/scheduler configuration or automated test files. Verify the actual scheduler history, quota, provider timestamps and alerting through the connected Supabase project before claiming freshness.
6. **News depends on a third-party browser endpoint.** Parsing and URL validation are present, but provider uptime, CORS and response changes remain external dependencies.
7. **Authentication needs scenario testing.** The source has session retrieval, auth-state subscription and role lookup, but no automated tests currently exercise refresh, expiry, sign-out, or unauthorized role transitions.
8. **Automated test coverage is limited.** CI currently performs dependency installation, TypeScript checking and a Vite production build. There are no dedicated unit/integration/E2E scripts in `package.json`.

## Fix applied during this audit

- **Admin optional cache resilience:** `cacheAdminData` now catches browser storage failures. Supabase remains the source of truth, and a full/unavailable `localStorage` can no longer turn an otherwise successful database load/write into an Admin error.
- Verification for this commit: GitHub Actions CI is expected to run on the feature branch; do not mark the fix verified until its run completes successfully.

## Existing verification evidence

- Mobile layout smoke tests previously passed at 320x740, 360x800, 375x812, 390x844, 430x932, 768x1024 and 844x390.
- User-reported physical-phone check: the Render test URL opened and looked good. This is visual/availability feedback, not proof of every backend action.
- Before the cache fix, the latest feature-branch CI run completed successfully for TypeScript and Vite production build. The cache-fix commit requires its own CI result.
- No live stream, payment transaction, production migration, or production deployment was performed as part of this audit.

## Next execution order

1. Verify CI for the Admin cache fix.
2. Add focused automated tests around data parsing, match filtering and admin data operations.
3. Design a transactional Admin write/delete endpoint or database RPC, first against isolated test data.
4. Trace the football sync scheduler and confirm freshness/quota evidence.
5. Add auth/role integration tests and review Supabase RLS/grants.
6. Keep streaming and payment disabled until their rights/provider/security prerequisites are satisfied.

## Guardrails

- Work only on `feat/product-feature-audit` until changes are reviewed.
- Do not merge PRs, deploy Cloudflare production, change production Supabase data/settings, alter DNS, or incur paid costs without separate explicit approval.
- Preserve fail-closed streaming and never fabricate scores, lineups, predictions, payments or rights approvals.


## Live Scores & Match Centre focused audit — 2026-12-05

### Source-level findings

- The Live Scores screen queries matches in a rolling window (seven days back and 30 days ahead), then resolves team and competition names and fetches events for the returned match IDs.
- The client refreshes the database every 60 seconds; the upstream sync function is separate. The Live Scores query limit was increased from 150 to 500 so a fuller fixture window is not silently truncated as the schedule is repopulated. Polling is not evidence that provider sync is running.
- The deployed sync Edge Function's scheduled `live` mode requested only `fixtures?live=all`; API-Football removes fixtures from that feed once they are no longer in play, so finished fixtures were never refreshed in GoalStream. The provider supports date ranges (`from`/`to`) with a selected timezone. The feature branch now changes scheduled `live` mode to reconcile yesterday through tomorrow in `Asia/Yangon`, using the same single API request per run, and maps API status `INT` to in-play rather than postponed.
- Match-event timeline sorting previously treated missing minutes as minute zero and ignored added time. It now places unknown-minute events last and sorts known events by minute and added time.
- Manual refresh and interval refresh could overlap; an older request could complete after a newer request and overwrite fresher state. Live Scores now aborts the previous request before starting a new one, passes the abort signal to Supabase queries, and aborts the active request on component unmount.
- Invalid kickoff timestamps now display `Kick-off TBC` rather than risking an invalid-date formatting exception; invalid timestamps do not match date filters.
- Match Centre Line Up, H2H, Prediction and Stats remain intentionally unavailable until verified data sources are connected.
- The match-detail view previously had markup for its hero, tabs and timeline but no matching component styles in `product.css`; this caused the page to look like unstyled/default UI. Added a dedicated responsive visual system for the match hero, score, team crests, status, tabs, info cards, event timeline and empty states.
- Removed the misleading `Watch Now` action from match details. It now displays the current official-broadcast availability state without implying a playable stream exists. Match detail tabs reset to Overview when another match is selected.
- Match events are now fetched only for the selected match instead of querying events for every fixture on initial list load. Fixture queries are paginated in 1,000-row batches to avoid silent truncation.
- The repository currently has no automated unit/integration test files or tracked scheduler/cron configuration. The connected Supabase project does have active cron jobs: live sync every two hours and daily logo sync. Recent live-sync runs succeeded at 10:00, 12:00 and 14:00 UTC on 2026-12-05, but success alone did not ensure finished-status reconciliation.
- API-Football documents `from`, `to` and `timezone` filters for fixtures, with a one-call-per-day recommendation when there are no fixtures in progress. The current Supabase schedule is already every two hours; this branch keeps the same cron/request count and broadens the existing request to cover two days back through seven days ahead. The app query window now matches that period and paginates fixture reads.

### Change and verification

- Updated `src/LiveScores.tsx` with request cancellation, stale-response protection, safe Myanmar-time formatting for invalid timestamps, and correct added-time ordering for match events.
- TypeScript and production build verification for this change: GitHub Actions run #58 passed.
- No provider API calls, production database changes, or stream access were performed.


### Live Supabase read-only evidence — 2026-12-05

- Connected project: GoalStream (`ioxmfljfrflywuucryxf`), status `ACTIVE_HEALTHY`.
- Active scheduled jobs: `goalstream-two-hour-live-sync` at `0 */2 * * *`; `goalstream-daily-logo-sync` at `30 2 * * *`.
- The live-sync job was configured to call mode `live`; its recent runs at 10:00, 12:00 and 14:00 UTC succeeded.
- At 15:09 UTC, a read-only snapshot showed 223 rows with status `live`, zero `finished`, zero `scheduled`, and 91 rows whose kickoff was more than three hours earlier. Oldest kickoff in the live set was 07:00 UTC; latest sync was 14:00 UTC. This is strong evidence of stale status records, although provider fixture-level status should be rechecked after the branch fix is deployed.
- Daily API budget usage was 17 of 25 at the time of the snapshot. The proposed change uses one request per scheduled run, same as the existing live sync.
- The database migration history lists eight core/schema/scheduler migrations plus the tracked RLS hardening migration. Those eight baseline migrations are not present in the repository; the repository's `user_roles` migration is also not listed in the live migration history. Reconcile migration history before any future fresh-project provisioning or schema change.
- Supabase advisor warnings currently include four RLS init-plan findings, five overlapping permissive SELECT-policy findings, and disabled leaked-password protection. No production changes were made to address them.
- All Supabase operations in this audit were read-only. The feature-branch Edge Function change has not been deployed to Supabase.


## Match Detail premium UI and upcoming-fixture pass — 2026-12-05

### Match Detail UI

- Added a premium responsive match-centre layout in `src/product.css`: stadium-style score hero, crest containers, status pills, official broadcast availability state, horizontally scrollable tabs, competition/kickoff/status cards, event timeline, and polished unavailable-data states.
- Removed the misleading Watch Now button because the Worker has no authorised playback event to open. The detail page now states broadcast availability without suggesting a playable stream.
- Reset the selected tab to Overview when the user opens a different match.
- Load match events only for the selected match, reducing unnecessary initial requests.
- Paginate fixture reads in 1,000-row batches rather than silently limiting the entire schedule.

### Upcoming fixture coverage

- The existing sync cron runs every two hours and is quota guarded. Do not add another cron or another provider request without checking the daily quota and getting approval.
- Broadened the existing single scheduled Fixtures request from yesterday-through-tomorrow to a rolling window of two days back through seven days ahead, using the API-Football `from`, `to`, and `timezone=Asia/Yangon` parameters.
- Aligned the client query window and date rail to the same rolling period. This makes upcoming fixtures available for the next week when the existing scheduled sync populates them.
- API-Football recommends once-daily fixture calls when no fixtures are in progress; the current two-hour schedule is existing production configuration and was not changed.
- The branch changes have not been deployed to Render or Supabase. The production cron and database remain unchanged.

## Additional live database and security review — 2026-12-05

### Read-only production evidence

- Rechecked the connected GoalStream Supabase project (ioxmfljfrflywuucryxf) using read-only catalog queries and table metadata.
- The project is healthy. Public schema currently includes user_roles, competitions, teams, matches, broadcasts, match_events, api_request_usage, premium_plans, and premium_payments.
- Current fixture snapshot: 223 matches have status live, 0 are finished, 0 are scheduled, 94 live rows have kickoffs more than three hours old, and 0 matches have kickoffs in the next seven days. This reinforces the stale-ingestion / missing-upcoming-fixtures finding. The feature-branch sync change has not been deployed, so this is the current production state, not a verification of the proposed fix.
- Supabase migration history currently lists nine versions. The repository's supabase/migrations directory contains only two files: the unrecorded user_roles migration and the recorded revoke_public_execute_rls_auto_enable hardening migration. Eight live baseline/schema/scheduler migrations are not represented in the repository. Do not run a fresh-project migration sequence or create replacement baseline migrations until the exact applied schema history is recovered and reconciled.
- RLS is enabled on all nine public tables. Policies are present for the public catalogue/match data, admin-managed writes, approved Myanmar broadcasts, and users reading their own role.
- The core catalogue tables (competitions, teams, matches, match_events, and broadcasts) currently grant broad table-level privileges to anon and/or authenticated; RLS policies still constrain which rows/actions are permitted. In particular, no anonymous write policies were found. This is not evidence of an immediately exploitable anonymous write path, but it is broader than least-privilege grants require. Recommend reviewing/revoking unnecessary anonymous DML privileges in a versioned migration after migration history is reconciled.
- api_request_usage, premium_payments, and premium_plans have RLS enabled and no browser-role grants/policies in the inspected snapshot. Keep them server-only unless a specific client use case is designed and reviewed.
- Several admin ALL policies use direct auth.uid() calls rather than scalar subqueries. Existing advisor findings also include policy-overlap/init-plan warnings. Review and tune the exact policies in a migration only after baseline reconciliation; no production policy or grant was changed.
- The Premium Edge Function assigns the premium role through an explicit administrator action. Since no payment provider is connected, this is a manual entitlement, not evidence of a paid subscription. UI copy should distinguish manual access from verified paid billing.

### Updated verification and boundaries

- Latest feature-branch TypeScript/production build passed: GitHub Actions run #85.
- Latest feature-branch Deno Edge Function check passed: run #23.
- Latest mobile viewport workflow passed: run #8. This exercises the existing Render test URL and is layout smoke coverage, not a complete functional/backend test.
- No production database rows, grants, policies, migrations, cron jobs, Edge Functions, Cloudflare resources, or DNS were changed.

- **Admin catalogue pagination fix (feature branch):** the live database contains 1,201 teams, while the previous Admin Dashboard query relied on PostgREST's default result cap and could silently return only the first 1,000. Updated loadAdminData() to read competitions, teams, and matches in stable 1,000-row pages. This is a read-path-only application change; it does not modify database rows. CI run #90 is required before marking this fix verified.

- **Supabase advisor refresh:** the current security checks report leaked-password protection disabled (warning) and RLS-enabled/no-policy findings for api_request_usage, premium_payments, and premium_plans (info). These three tables have no browser-role grants in the inspected snapshot and are intended to remain server-only.
- **Performance checks:** four admin policies have auth.uid() init-plan warnings; five authenticated SELECT paths have overlapping permissive policies; four foreign keys are missing covering indexes (match_events.team_id, matches.home_team_id, matches.away_team_id, premium_payments.plan_id); one premium_payments user_id index is currently unused. Treat index changes as measured database work, not automatic cleanup.
- Supabase reports both premium-admin and sync-football Edge Functions active. premium-admin has platform JWT verification enabled; sync-football has it disabled for its custom cron-secret path and performs explicit user/admin validation for interactive requests. No function was deployed or changed during this audit.
- The Premium Dashboard now labels the metric “Premium Access” and explains that role-based access is not the same as verified paid billing. The account entitlement UI remains manual/admin-managed until a payment provider and signed webhook flow exist.

### Admin save failure recovery — 2026-12-05

- Added a UI-level in-flight guard so Admin record edit/delete actions and repeat saves are disabled while a save is running.
- When a multi-request save fails, the UI attempts to reload the authoritative catalogue from Supabase and warns that earlier requests may already have succeeded. This prevents the interface from silently treating an uncertain partial write as a clean rollback.
- This is not atomic CRUD. A transactional server-side operation still requires exact recovery/reconciliation of the eight applied migration definitions missing from the repository. No production schema or migration was changed.
- Verification: TypeScript/production build passed on code commit `1c00ee3cd181a6fddb6586f8d17f65e04a11be2a` (push run #47537583538 and PR run #47537586994); Deno Edge Function type-check passed (run #47537586988).

## Important product task — Premium Match Centre click-through

The Match Centre is a core product priority. The feature branch already contains a styled score hero, team crests, status, tabs, match information cards, event timeline and responsive CSS. Remaining work is to polish the tap-from-match-card journey and visual hierarchy, verify selected-match correctness through refresh/back navigation, improve event timeline presentation using verified stored events, and test all loading/empty/error/status states. Validate touch navigation and overflow at small phones, standard phones, tablet and landscape sizes. The Line Up, H2H, Prediction and Stats panels must remain clearly unavailable until verified sources are integrated; do not invent content. Add click-through regression tests and complete Render test-site visual QA only after its branch is explicitly switched. This is high priority and remains on the feature branch; no production deploy or merge without approval.

### Match Centre interaction polish — 2026-12-05

- Match-card actions now expose an accessible label naming the selected home and away teams and match status.
- Selected-match score uses a polite live region so refreshed scores can be announced by assistive technologies.
- Added keyboard focus visibility for match cards, tabs and Back navigation, plus touch and reduced-motion refinements.
- This is incremental accessibility/interaction polish, not completion of the premium Match Centre task. Correct-match click-through, event rendering, small-screen regression and Render visual QA still require explicit verification. No production deploy or database changes.

## Production release and Match Centre E2E update — 2026-12-05

- Owner approved release changes to main and the Cloudflare production Worker on 2026-12-05. The complete release PR must be retargeted to main and all checks re-run against that base before merge.
- Added a Playwright workflow using isolated mock Supabase responses. It verifies the exact match card opens the matching Match Centre, score and event timeline are correct, Stats/Line Up show honest unavailable states, Back returns to the list, switching to a second fixture does not retain the first score, and Overview resets on selection change.
- All seven viewports passed: 320x740, 360x800, 375x812, 390x844, 430x932, 768x1024 and 844x390. Workflow run #47538971810 passed; frontend TypeScript/production build run #47538971973 passed.
- The test uses mock data and does not prove the live Supabase/provider integration. Cloudflare feature Preview build succeeded, but Preview has no Supabase publishable key by design. No real-data Preview connection or production writes were made.
- Read-only production snapshot at 2026-12-05 15:55 UTC: 223 matches marked live; 123 live matches have kickoffs more than three hours old; zero finished or scheduled rows; zero fixtures in the next seven days. The source fix to reconcile a rolling -2/+7 day window is not deployed. API usage is 17/25; the existing two-hour cron remains active and unchanged.
- Production contains a user_roles table with RLS enabled and one row, but the corresponding repository migration version is not present in remote migration history. Eight other applied schema/scheduler migration definitions remain missing. Do not apply schema migrations or reconstruct missing SQL by guesswork.
- The sync-football Edge Function remains at production version 15; source changes are not deployed. Review the exact diff and quota before deployment. No Supabase rows, schema, migrations, cron jobs, Edge Functions, Cloudflare production Worker or DNS were changed in this audit step.
- The Vercel GitHub status is rate-limited for 24 hours; the configured production host is Cloudflare Workers Builds, whose feature Preview build succeeded.


## Global Leagues & Clubs catalogue expansion — 2026-12-05

- Production read-only snapshot: 265 active competitions, 2,323 active teams, 2,110 team crest URLs, and 19 stored competition logo URLs. 227 competitions and 1,607 teams already have API-Football IDs. The current local database is therefore incomplete relative to provider coverage.
- API-Football's official coverage page currently lists 1,254 leagues and cups. Its documentation says /leagues returns the competition catalogue and season metadata; /teams requires a league and season and returns that competition's teams. Logos are available from the provider media CDN. This means the full team catalogue cannot be loaded with one request; it requires one request per competition/season.
- The Leagues UI now replaces the bottom News tab, keeps News on Home, and reads all active competition rows and selected competition teams with deterministic 1,000-row pagination. It supports provider logo URLs, country flags/initials fallback, global search and continent filters.
- The existing daily goalstream-daily-logo-sync job retains its schedule and request ceiling but its logos mode is being repurposed as a staged directory importer: initial run fetches /leagues once and upserts provider competitions in batches; later work imports up to 10 league team lists per daily run. The first run can use 1 catalogue request plus up to 9 team requests. Subsequent runs can use up to 10 team requests.
- The importer uses the existing claim_api_football_request 25/day budget. At inspection, 22/25 requests had already been used that UTC day, consistent with the existing 12-per-day live sync plus up to 10-per-day daily logo job. No quota increase, paid provider plan, extra cron, new table, migration, or schema change is included.
- Provider clubs are matched by numeric provider ID first, then normalized name/country only when no provider ID exists. Competition memberships are appended, not overwritten. A per-competition data_status checkpoint records pending/complete state and season so failed imports can retry on a later daily run.
- No provider request or production data-row import was performed during implementation because the current daily safety budget was 22/25. Production deployment is complete: Cloudflare main build c0171c8 succeeded and Supabase sync-football Edge Function version 21 is deployed. Existing daily and two-hour cron schedules remain unchanged; no schema, grants, RLS policies, or Cloudflare DNS were changed. The first real provider import is scheduled for 2026-12-06 at 02:30 UTC, after the daily budget resets.
- Known caveat: competitions whose provider season has no participants will be shown with a queued/empty club state; this is not proof that the real-world competition has no teams. The user-facing UI distinguishes pending imports from confirmed empty provider responses.


- The importer now maps known seeded competition IDs to their existing GoalStream IDs before name/country matching, preventing known provider aliases from creating duplicate league cards. It refreshes the full competition list every 30 days and only requeues club lists when the provider season changes or a competition is newly added.
- With the current 25/day application budget and 12 live-score calls/day, the staged job uses up to 10 team-list requests/day. A complete 1,254-competition team pass is therefore approximately 126 daily runs, subject to provider seasons/empty competitions; this deliberately avoids extra API spend.
