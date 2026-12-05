# GoalStream engineering audit

Date: 2026-12-05  
Repository: `ronalddeartimiscollins/GoalStream`  
Scope: React/Vite application, responsive UI, Cloudflare Workers, Supabase schema and Edge Functions.

## Changes completed

- Added mobile/tablet responsive rules for narrow viewports, match cards, Match Centre, league directory, admin and premium layouts, touch targets and safe-area insets.
- Replaced the primary navigation with **Home / Watch / Schedule / News / Profile**. The worldwide league directory remains reachable from Home.
- Added a Watch page that lists only rights-approved broadcast events and mounts the existing HLS player for a selected approved event.
- Added a football news feed backed by ESPN's public soccer news endpoint, with loading, empty and retry states.
- Added fail-closed Cloudflare Worker routes: `GET /api/streams` returns an empty event list, and `GET /api/streams/:eventId/playback` returns 404 until an authorised feed is configured. These routes prevent the SPA fallback from returning HTML to API clients.
- Confirmed the existing Cloudflare Worker is `goalstream` at `https://goalstream.ronalddeartimiscollins.workers.dev`, with Workers Builds already connected to this GitHub repository. Production builds watch `main`; the responsive branch uses a Preview.
- Added the required empty `previews` block to `wrangler.jsonc`. Cloudflare's previous Preview deploy failed because this block was missing.
- Removed Supabase URL and publishable-key environment variables from the Preview build configuration so Preview builds cannot access production Supabase data. Production build settings remain unchanged.
- Fixed the malformed Bearer-token regular expression in the deployed `sync-football` Supabase Edge Function. The function is version 15 and the corrected source is tracked in the repository.
- Added `supabase/config.toml` to preserve intended Edge Function JWT verification settings.
- Revoked browser-facing `EXECUTE` privileges on `public.rls_auto_enable()` from `PUBLIC`, `anon` and `authenticated`; verified the `ensure_rls` event trigger remains enabled.
- Corrected README and migration comments that incorrectly described Google sign-in and browser-local-storage admin CRUD. The current account UI uses email/password and admin CRUD uses Supabase tables.
- Added GitHub Actions CI for TypeScript checking and the Vite production build on Node.js 22.

## Findings and remaining work

### Product and UX
- The Watch experience is wired to the existing streaming contracts, but there are currently no authorised stream events. The Worker deliberately returns an empty list and denies playback until a rights-verified backend is implemented.
- Real-device visual QA has not been run. Validate 320px, 360px, 375px, 430px and tablet widths before merging.
- The News page depends on ESPN's public soccer news endpoint and should be monitored for availability and response-shape changes.

### Authentication and security
- Supabase Auth's leaked-password protection is disabled. The connected GoalStream Supabase organization is on the Free plan, and Supabase documents this feature as Pro-plan-and-above. Do not upgrade solely for this check; enforce strong password length/complexity settings available on the current plan and revisit if the project later upgrades.
- Supabase advisors report RLS performance warnings: direct `auth.uid()` calls in admin policies on competitions, teams and matches should be wrapped in scalar SELECTs; several tables also have overlapping permissive SELECT policies.
- `api_request_usage`, `premium_payments` and `premium_plans` have RLS enabled with no policies. They currently have no anon/authenticated table grants and are used by trusted server-side code; retain that restricted grant model unless client access is intentionally introduced.
- The `sync-football` function intentionally has platform JWT verification disabled to support a custom cron-secret path, but it performs explicit admin JWT/role validation for interactive requests. Keep that validation in place.
- Preview builds are intentionally disconnected from Supabase production. A separate staging Supabase project can be added later if integration testing is needed.

### Build, deployment and quality gates
- `npm run build` performs TypeScript checking and Vite production bundling. GitHub Actions passed on the commit containing the five-tab navigation, News/Watch pages and fail-closed API routes.
- Cloudflare Workers Builds is the deployment integration; production uses the `main` branch and the feature branch builds as a Preview. The Preview deploy command requires `previews: {}` in Wrangler configuration.
- The repository has no dedicated unit-test or lint scripts, and no `package-lock.json` is currently tracked, so CI uses `npm install` rather than a reproducible `npm ci` install.
- The live Supabase project has eight existing schema migrations that are not present in the repository. Only the user-role migration and the new privilege-hardening migration are tracked; recover and commit the missing baseline migrations before relying on fresh-project provisioning.
- Device-level visual testing and a successful Cloudflare Preview deployment still need confirmation.

## Recommended next steps

1. Confirm the latest Cloudflare Preview build completes and inspect the Preview on mobile/tablet sizes.
2. Implement the authorised broadcast backend and rights-review workflow before publishing any live video.
3. Add integration tests for admin CRUD, sync authorization and playback fail-closed behavior.
4. Reconcile the missing Supabase baseline migrations and remaining RLS advisor warnings.
5. Perform real-device visual QA at 320px, 360px, 375px, 430px and tablet widths.
