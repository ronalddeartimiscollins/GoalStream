# GoalStream engineering audit

Date: 2026-12-05  
Repository: `ronalddeartimiscollins/GoalStream`  
Scope: React/Vite source, responsive CSS, Supabase schema and Edge Functions.

## Changes completed

- Added a mobile/tablet responsive compatibility layer in `src/styles.css` for narrow viewports, match cards, match centre, league directory, admin and premium layouts, touch targets and safe-area insets.
- Fixed the malformed Bearer-token regular expression in the deployed `sync-football` Edge Function. The function is now version 15 and the corrected source is tracked at `supabase/functions/sync-football/index.ts`.
- Added `supabase/config.toml` to preserve the intended JWT verification settings for both Edge Functions when deployed from source.
- Reviewed all public-schema SECURITY DEFINER functions. After the fix, the cron-secret and API-budget functions are executable only by `service_role`/the owner; the RLS event-trigger function is no longer executable by browser roles.
- Revoked `EXECUTE` on `public.rls_auto_enable()` from `PUBLIC`, `anon` and `authenticated`. The `ensure_rls` event trigger remains enabled. Verified: anon and authenticated cannot execute the function; postgres retains execute permission.
- Corrected README and migration comments that incorrectly described Google sign-in and browser-local-storage admin CRUD. The current account UI uses email/password and admin CRUD uses Supabase tables.

## Findings and remaining work

### Product and UX
- The current app navigation is Home / Matches / Favourite / Leagues / Settings, while the README's intended streaming navigation describes Home / Watch / Schedule / News / Profile. Product direction and navigation need one agreed source of truth.
- `VideoPlayer.tsx` exists, but the current `src/App.tsx` does not mount it. Playback endpoints remain fail-closed until rights-cleared streams and a backend provider are configured.
- Real-device visual QA has not been run. Validate 320px, 360px, 375px, 430px and tablet widths before merging the responsive changes.

### Authentication and security
- Supabase Auth's leaked-password protection is disabled. The connected GoalStream Supabase organization is on the Free plan, and Supabase documents this feature as Pro-plan-and-above. Do not upgrade solely for this check; enforce strong password length/complexity settings available on the current plan and revisit leaked-password protection if the project later upgrades.
- Supabase advisors report RLS performance warnings: direct `auth.uid()` calls in admin policies on competitions, teams and matches should be wrapped in scalar SELECTs; several tables also have overlapping permissive SELECT policies.
- `api_request_usage`, `premium_payments` and `premium_plans` have RLS enabled with no policies. They currently have no anon/authenticated table grants and are used by trusted server-side code; retain that restricted grant model unless client access is intentionally introduced.
- The `sync-football` function intentionally has platform JWT verification disabled to support a custom cron-secret path, but it performs explicit admin JWT/role validation for interactive requests. Keep that validation in place.

### Build and quality gates
- `npm run build` performs TypeScript checking and Vite production bundling.
- Added `.github/workflows/ci.yml` to run the TypeScript/production build on Node.js 22 for pull requests and pushes.
- The repository has no dedicated unit-test or lint scripts, and no `package-lock.json` is currently tracked, so CI uses `npm install` rather than a reproducible `npm ci` install.
- The live Supabase project has eight existing schema migrations that are not present in the repository. Only the user-role migration and the new privilege-hardening migration are tracked; reconstruct and commit the missing baseline migrations before relying on fresh-project provisioning.
- GitHub reported a successful Vercel status check for the earlier responsive CSS commit. The new CI workflow has not yet completed, and no device-level visual test has been run in this audit.

## Recommended next steps

1. Add CI for typecheck/build and automated responsive smoke tests.
2. Refactor the remaining RLS policy performance warnings and enable leaked-password protection.
3. Reconcile the product navigation and mount the authorised Watch experience only when a rights-cleared stream backend exists.
4. Add integration tests for admin CRUD, sync authorization, premium administration and playback fail-closed behavior.
