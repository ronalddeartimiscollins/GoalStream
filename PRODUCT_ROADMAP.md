# GoalStream Product & Engineering Roadmap

Updated: 2026-12-05
Repository: `ronalddeartimiscollins/GoalStream`
Working branch: `feat/product-feature-audit`
Base: `fix/mobile-responsive`

## Priority and release guardrails

This is the active, high-priority GoalStream roadmap. Work proceeds in the test/feature branch only.

- Owner explicitly approved release changes to main and Cloudflare production on 2026-12-05. Merge/deploy only after the release gates below pass.
- Do not apply Supabase schema/data migrations, change cron cadence, or alter DNS while the migration-history gap and quota risks remain unresolved. A code-only Worker release is separate from database/function operations.
- Do not introduce paid services, plans, domains, or provider commitments without separate explicit approval.
- Never fabricate fixtures, scores, broadcast availability, payment status, or rights approvals.
- Keep broadcasts fail-closed: only rights-approved events may be listed and played.
- Keep private provider keys and Supabase service-role keys out of browser bundles and Git.

## Phase 1 — Feature-by-feature product audit (active)

Inspect each feature end-to-end: UI, state, data source, API/backend, authorization, loading/empty/error states, mobile behavior, and automated test coverage.

- [ ] Home and primary navigation
- [ ] Live Scores and match list
- [ ] Match details: events, lineups, stats, head-to-head, predictions
- [ ] Watch and HLS Video Player
- [ ] Schedule and date filtering
- [ ] Football News
- [ ] Profile, authentication, and session handling
- [ ] Admin Dashboard: competitions, teams, matches, sync tools
- [ ] Premium Dashboard: plans, roles, payments, revenue
- [ ] League directory, search, and region filters

For each feature, record reproducible defects, severity, root cause, proposed fix, and verification evidence before marking it complete.

## Phase 2 — Feature fixes and product improvements

- [ ] Fix confirmed broken actions and state transitions.
- [ ] Standardize loading, empty, retry, and error states.
- [ ] Verify live score and fixture data freshness, time zones, and provider quota handling.
- [ ] Verify match-detail panels use real data and clearly label unavailable data.
- [ ] Implement a trusted, rights-reviewed broadcast publishing and playback backend before enabling live video.
- [ ] Make news loading resilient to provider failures and response changes.
- [ ] Verify authentication, role checks, account status, and sign-out behavior.
- [ ] Make Admin CRUD safe against partial writes and accidental deletion; prefer transactional server-side operations.
- [ ] Complete payment-provider integration and server-verified webhook reconciliation before activating paid subscriptions.
- [ ] Improve accessibility, touch targets, and responsive behavior without regressing the passed mobile layouts.

## Phase 3 — Database, security, and operations

- [ ] Recover and reconcile the eight existing Supabase baseline migrations missing from the repository.
- [ ] Reconcile Supabase RLS advisor findings, including admin-policy performance and overlapping permissive policies.
- [ ] Verify grants and policies for user roles, admin data, premium plans, payments, and API usage tables.
- [ ] Review Edge Function authentication, authorization, cron-secret handling, input validation, and rate limits.
- [ ] Add audit logging for sensitive admin and entitlement changes.
- [ ] Add safe backup/restore and migration validation procedures.
- [ ] Keep Preview/test data isolated from production data.

## Phase 4 — Quality gates and release readiness

- [ ] Add unit/integration tests for core data logic and admin authorization.
- [ ] Add end-to-end tests for login, match browsing, admin CRUD, premium entitlements, and fail-closed playback.
- [ ] Verify desktop, tablet, and phone viewports, including the seven viewport sizes already covered by mobile smoke QA.
- [ ] Test on real iOS and Android devices where available.
- [ ] Check performance, accessibility, browser console errors, and network failures.
- [ ] Produce a final release checklist and rollback plan.
- [ ] Request explicit approval before any production deployment or PR merge.

## Initial audit observations (not yet resolved)

These are source-level observations from the current feature branch, not claims that a live production defect has been reproduced.

1. **Watch / streaming:** the Worker currently returns an empty stream schedule and a 404 playback response. The UI and HLS player are present, but an authorised broadcast backend and rights-review workflow are still required.
2. **News:** the browser calls ESPN's public soccer news endpoint directly. The first hardening change now validates the response shape and accepts only HTTPS story/image URLs; runtime provider availability, schema compatibility, and cross-origin/network behavior still need verification.
3. **Admin CRUD:** `writeAdminData` upserts three tables and then deletes removed records in separate requests. This is not an atomic transaction; partial completion and destructive-diff behavior need review before relying on it.
4. **Premium:** the dashboard uses a trusted Edge Function, but the current code/report indicates no payment provider is connected. Paid access must never be granted based only on a client action.
5. **Football data:** the app has a database-backed Live Scores path and an optional football API adapter. Verify the full ingestion-to-display path, freshness, and empty/error behavior.
6. **Database migrations:** the existing audit report records eight live Supabase schema migrations not yet represented in the repository. Recover their exact definitions and ordering; do not recreate them from guesses.
7. **RLS:** the existing audit records policy performance and overlap warnings that require a fresh, evidence-based review.

8. **Match Centre:** the Overview panel uses stored match events, but Line Up, H2H, Prediction, and Stats are explicit “not available yet” placeholders. These should be treated as unfinished features, not working data panels.
9. **Match-to-watch action:** the Match Centre “Watch Now” control currently toggles an informational notice rather than navigating to an available broadcast. It should be connected to the authorised Watch flow when a matching rights-approved event exists; otherwise it should clearly explain availability.
10. **Schedule refresh:** Live Scores polls the database every 60 seconds and provides a manual refresh on the full schedule page. Verify request overlap, stale-data handling, and date/time filtering during feature tests.

## Current verification baseline

- Automated mobile layout smoke checks passed for seven viewports: 320x740, 360x800, 375x812, 390x844, 430x932, 768x1024, and 844x390.
- The user manually opened the Render test site on a phone and reported that everything looked good.
- This is not yet full feature, payment, stream, security, or production verification.


## Work log

### 2026-12-05 — Initial source audit and first fix

- Created the isolated working branch `feat/product-feature-audit` from `fix/mobile-responsive`.
- Added this roadmap as the project-wide priority tracker.
- Reviewed the Home/navigation, Live Scores/Match Centre, Watch/HLS, News, Account, Admin, Premium, football data, sync Edge Function, and Worker source paths.
- Updated `src/News.tsx` to validate the ESPN response shape, discard malformed articles, allow only HTTPS story/image URLs, and safely format invalid publication dates.
- Updated `src/streaming.ts` to reject malformed broadcast events and display only records with approved rights and a valid live/upcoming status.
- Updated Admin team deletion to block deletion when existing matches still reference that team, and added a confirmation before deleting a team or match. This reduces accidental and referential-integrity failures; backend deletion remains non-transactional and still needs a server-side atomic design.
- Replaced outdated Vercel-specific setup guidance in the Account screen with hosting-neutral deployment guidance.
- Updated `.github/workflows/ci.yml` so pushes to `feat/**` branches run the TypeScript and production build checks.
- GitHub Actions TypeScript and production build check passed for the News/CI changes (run #46) and the Admin delete-guard changes (run #48).
- Remaining high-priority findings: unfinished Match Centre data panels; Watch backend intentionally has no authorised streams; Admin CRUD is multi-request and not atomic; Premium checkout provider is not connected; migration/RLS reconciliation remains outstanding.

- GitHub Actions run #48 passed TypeScript and production build checks for the Admin delete-guard commit. The streaming-event validation change was committed immediately afterward and is included in the latest branch state; its final build verification is pending.
- Final build verification is running again for the latest Account setup-copy change; verify the run before closing this work session.

### 2026-12-05 — Feature audit and Admin cache reliability fix

- Completed a source-level feature review of Home/navigation, Live Scores, Match Centre, Watch/HLS, Schedule, News, Profile/Auth, Admin, Premium, League Directory, data access and the relevant Worker/Edge Function paths.
- Added `FEATURE_AUDIT.md` with feature status, P1/P2 findings, verification boundaries and the next execution order.
- Fixed `src/adminStore.ts` so unavailable/full browser localStorage cannot turn a successful Supabase data operation into an Admin error; the cache remains optional and Supabase remains authoritative.
- GitHub Actions CI passed on the cache-fix commit: run #55 (TypeScript and production build).
- Phase 1 source review findings are recorded. Runtime feature/integration testing remains open; do not mark the entire product audit or release readiness complete.


### 2026-12-05 — Live Scores & Match Centre reliability pass

- Audited Live Scores database queries, 60-second polling, date/status filtering, MMT rendering, event timeline, and the API-Football sync Edge Function.
- Updated `src/LiveScores.tsx` to abort overlapping Supabase refresh requests and cancel in-flight work on unmount, preventing older responses from overwriting newer data.
- Hardened MMT date formatting for invalid kickoff timestamps and corrected event ordering for added time and unknown-minute events.
- Recorded the remaining Match Centre placeholder panels and the missing tracked scheduler/test configuration in `FEATURE_AUDIT.md`.
- GitHub Actions TypeScript and production build passed for the Live Scores reliability fix: run #58.
- Upstream fixture ingestion cadence, API quota history, and actual Supabase scheduler configuration still require live Supabase inspection; no such production access or changes were made.


### 2026-12-05 — Production sync diagnosis and scheduled reconciliation fix (feature branch only)

- Read-only inspection of the connected GoalStream Supabase project confirmed the two-hour live-sync cron job is active and recent runs succeeded.
- The database snapshot nevertheless showed 223 matches marked `live`, no `finished` or `scheduled` rows, and 91 matches with kickoff times more than three hours old. This strongly indicates the existing `live=all`-only ingestion leaves completed fixtures stale after they disappear from the live feed.
- Confirmed API-Football's Fixtures endpoint supports `from`, `to`, and `timezone` filters. Updated the feature-branch `sync-football` scheduled mode to reconcile yesterday through tomorrow in `Asia/Yangon` using one API request per run, and corrected the provider's `INT` status mapping.
- Added a dedicated Deno CI workflow for the Supabase Edge Function. The first CI attempt revealed that Deno 2 requires npm dependencies to be installed when the repository has a root `package.json`; the workflow now runs `deno install` before `deno check`. Verify the new Deno run before calling the Edge Function change type-checked.
- No Edge Function deployment, cron modification, production data update, or Supabase migration was performed. The source fix remains in the open draft PR until reviewed and separately approved.

- Added a Deno type-check workflow for the sync Edge Function; it passed on the updated branch in GitHub Actions run #10. The frontend CI run for the latest query-cap adjustment is still in progress.


### 2026-12-05 — Premium Match Detail and upcoming fixtures

- Added a responsive premium Match Centre visual system: score hero, team crests, status badge, broadcast availability, scrollable section tabs, match information cards, event timeline and unavailable-data states.
- Removed the non-functional Watch Now CTA and show honest official-broadcast availability instead.
- Reset Match Centre to Overview on each newly selected match and fetch events only for that match.
- Paginate match reads in 1,000-row batches to avoid a fixed result cap.
- Broadened the existing single scheduled football fixture request to two days back through seven days ahead in Myanmar Time, and aligned the client query/date filters to the same window. No extra provider request or cron job was added.
- The existing two-hour production cron and all production Supabase settings remain unchanged. The branch has not been deployed.
- API-Football's current documentation notes that fixtures support date-range and timezone filters and recommends one call per day when no matches are in progress; retain quota monitoring and revisit the existing scheduler cadence separately.

### 2026-12-05 — Database security, freshness, and Admin catalogue follow-up

- Rechecked production Supabase table metadata, RLS policies, browser-role grants, migration history, Edge Function settings, and current advisor findings using read-only operations.
- Confirmed 154 competitions and 1,201 teams. The Admin Dashboard's previous unpaginated reads could silently stop at 1,000 rows; added stable 1,000-row pagination for competitions, teams, and matches.
- Latest production fixture snapshot still has 223 rows marked live, 94 live rows older than three hours, no finished/scheduled rows, and no fixtures in the next seven days. The updated fixture reconciliation remains in the feature branch and has not been deployed.
- Confirmed nine live migration versions but only two migration files in the repository. Eight applied baseline/schema/scheduler migrations are missing from source control; do not run/reconstruct migrations until exact applied definitions and order are recovered.
- Recorded RLS init-plan, overlapping policy, unindexed-FK, unused-index and leaked-password-protection findings. No production policy, grant, index, schema, data, scheduler or Edge Function changes were made.
- Clarified Premium UI copy so manual role-based Premium access is not confused with verified paid billing.
- Admin pagination code passed TypeScript and production build in GitHub Actions run #93. Latest documentation-only commit has its own CI run in progress; latest Deno checks passed through run #28 when completed.
- Continue Phase 1 audit and integration-test coverage. Keep Render branch deployment and production release separate from this work.

### 2026-12-05 — Admin save recovery and duplicate-action guard

- Prevented overlapping Admin Dashboard saves and disabled edit/delete controls while a save is in progress.
- If the multi-request Admin write fails, the dashboard now attempts to reload authoritative records from Supabase and explains that earlier requests may already have succeeded. If the recovery read also fails, the UI tells the administrator to reload before retrying.
- This improves recovery and reduces accidental repeated actions, but does not make the current multi-request write atomic. A transactional server-side operation remains blocked on recovering and reconciling the eight missing applied migration definitions.
- Verification: frontend TypeScript/production build passed on commit `1c00ee3cd181a6fddb6586f8d17f65e04a11be2a` (push run #47537583538); Supabase Edge Function type-check passed (run #47537586988). A duplicate PR-triggered frontend run was still in progress at the time of this note.
- No production database, migrations, Edge Functions, Cloudflare resources, DNS, or deployment settings were changed.

## IMPORTANT TASK — P1: Premium Live Match Centre experience

**Priority:** High — core product experience. **Status:** In progress; existing Match Centre foundation and responsive styling are present on this feature branch, but the complete click-through experience still needs visual polish, interaction QA and verified-data coverage.

**User journey:** From Home or Schedule, tapping any live match card must open that exact match's Match Centre reliably, with a clear Back to matches action. The selected match must remain correct while the view refreshes and must not show another fixture's data.

**Premium design direction:**
- Create a distinctive score hero with competition context, team crests/names, score, live minute/status, kick-off details and restrained GoalStream accent lighting.
- Make the match timeline the primary Overview content, with readable event rows and clear goal/card/substitution treatment using only stored verified events.
- Keep section navigation touch-friendly, horizontally scrollable on narrow phones, with visible selected/focus states.
- Present match information in compact hierarchy-led cards; use responsive layouts from 320px phones through tablet and desktop.
- Make loading, missing data, finished, postponed and error states polished and explicit. Never fabricate stats, lineups, predictions, events or broadcast availability.
- Add automated click-through and responsive regression coverage, then verify the feature on the Render test site after explicitly switching its branch through the Dashboard. Do not claim visual QA before that happens.

**Acceptance criteria:**
1. Tapping a match opens the correct Match Centre; Back returns to the prior match list context.
2. Score, teams, competition, status and events correspond to the selected match only.
3. Overview, Line Up, H2H, Prediction and Stats have accessible, keyboard/touch-operable navigation and honest unavailable-data states.
4. No horizontal overflow or clipped content at 320px, 360px, 375px, 390px, 430px, 768px and landscape phone sizes.
5. Loading, empty, error and status variants are tested; CI passes.
6. Render visual QA is recorded separately from CI and does not imply production deployment.

**Guardrails:** Work on `feat/product-feature-audit`; no merge, production deploy, schema changes, paid provider, or invented football data. The existing Match Centre visual foundation is already in `src/LiveScores.tsx` and `src/product.css`; next implementation pass should refine and test it rather than rebuild blindly.

### Match Centre implementation progress — 2026-12-05

- Added accessible labels to each match-card action so assistive technology announces the actual home/away teams and match status before opening the detail view.
- Added polite live-region announcements for the selected match score, preserving visual score display while making refreshed scores available to screen readers.
- Added clear keyboard focus indicators to match cards, Match Centre tabs and Back navigation; improved touch handling, team-name clamping and reduced-motion behavior.
- Verification is pending for this incremental implementation; run CI and add click-through/viewport regression coverage before considering the P1 task complete. Render visual QA remains pending because the Render test site is still connected to `fix/mobile-responsive`.
### 2026-12-05 — Match Centre E2E and production release preparation

- Added scripts/match-centre-qa.mjs and .github/workflows/match-centre-qa.yml. The browser test builds with a local mock Supabase endpoint and never connects to production credentials or writes to production data.
- Playwright verified Home → exact live Match Centre → verified event timeline → Stats/Line Up unavailable states → Back → a different upcoming match, confirming the score does not leak between selected fixtures and Overview resets on match change.
- All seven viewports passed: 320x740, 360x800, 375x812, 390x844, 430x932, 768x1024 and 844x390. Workflow run #47538971810 passed; frontend build run #47538971973 passed.
- Latest Cloudflare feature Preview build completed successfully and produced a branch-specific Preview URL. The Preview build deliberately has no Supabase publishable key, so this confirms build/deploy packaging, not real-data runtime behavior.
- Owner has now approved release changes to main and Cloudflare production. Before merging, retarget the complete release PR to main, re-run checks against that base, and retain a rollback path.
- Production Supabase remains unchanged. Read-only snapshot at 2026-12-05 15:55 UTC still showed 223 matches marked live, 123 of them with kickoff more than three hours old, zero finished/scheduled rows and zero fixtures in the next seven days. The new sync function is not deployed; current daily API usage is 17/25 and the existing two-hour cron remains unchanged.
- The user_roles table exists in production with RLS enabled and one row, but its migration version is absent from remote migration history. Removed a personal email address from the untracked source migration; do not apply migrations until the full migration history is reconciled.
- A Vercel check is rate-limited for 24 hours; Cloudflare Workers Builds and GitHub CI checks succeeded. Cloudflare is the configured production deploy target for this repository.

### 2026-12-05 — Mobile startup payload improvement

- Build output showed the lazy HLS VideoPlayer chunk (about 600 KB minified) was still included in the PWA service-worker precache, causing mobile installs/startup to download player code before any authorised stream was selected.
- Added a Workbox glob exclusion for VideoPlayer chunks so the lazy player remains on-demand. Extended the Playwright workflow to fail if the generated service worker precaches the HLS player.
- Verification: Playwright run #47539392955 passed the seven Match Centre viewport/click-through checks and the PWA precache assertion. Latest branch CI/E2E checks are being repeated after the migration-reference cleanup.


## Global Leagues & Clubs directory — 2026-12-05

- Replaced the bottom-navigation News destination with **Leagues**; News remains reachable from Home discovery.
- Added a responsive worldwide competition directory with search, continent filters, league artwork, and a team directory with club crests and graceful image fallbacks.
- The current production catalogue snapshot contains 265 active competition rows and 2,323 active teams; this is not yet worldwide-complete.
- Expanded the existing daily API-Football sync job (the existing logos mode) into a staged global catalogue importer. Its first run fetches the provider's complete /leagues catalogue, then imports clubs for up to 9 competitions on that first run and up to 10 competitions per later run. Each league uses its current season, or latest available season when no season is marked current.
- Imported clubs are matched by provider team ID first, then cautious name/country matching; memberships are appended rather than replacing other league memberships. Provider crests and league badges are stored. Competitions with no available season are marked honestly and skipped rather than inventing clubs.
- The importer uses the existing 25-request/day application safety budget and existing daily logo-sync cron. It does not add a cron job, paid service, provider subscription, schema migration, or database table. Existing two-hour live sync remains unchanged. The current day's usage was 22/25 at inspection, so do not manually trigger provider requests until the daily budget resets.
- Production release completed on 2026-12-05: main commit c0171c8 was deployed successfully through the existing Cloudflare production Workers Build, and sync-football Edge Function version 21 was deployed with the staged importer. The first provider catalogue import and club batches are pending the next existing daily cron run (2026-12-06 at 02:30 UTC). Do not claim all 1,254 provider-listed competitions or their teams are already imported.
- API-Football documentation states its /leagues endpoint returns available leagues/cups and their seasons, while /teams requires a league and season; provider coverage currently advertises 1,254 competitions. See https://www.api-football.com/documentation_v3 and https://www.api-football.com/coverage.
- TypeScript/production build, Supabase Edge Function type-check, seven-viewport Playwright click-through, and Cloudflare Workers Build all passed before release. The existing Render test site still uses fix/mobile-responsive, so no Render visual QA claim is made for this feature.


- The provider catalogue refreshes every 30 days. If a league's season is unchanged and already complete, its team list is not re-requested; new competitions and changed seasons return to the pending queue. Known seeded provider IDs are mapped back onto existing GoalStream competition IDs to avoid duplicate cards.
- Estimated first pass: up to 10 team lists per daily run for approximately 126 runs at the current 25-request daily app budget, while retaining the existing two-hour live sync. This can be faster where provider entries have no available season, but no paid quota increase is assumed.
