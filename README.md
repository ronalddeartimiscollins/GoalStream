# GoalStream

A Myanmar-focused, free-to-watch football streaming platform prototype built with React, TypeScript, Vite and HLS.js.

## Product direction

GoalStream is a **live football video platform**, not a live-score app. The intended model is free viewing supported by advertising and sponsorship. It is intended to catalogue professional football leagues and competitions worldwide, while excluding Myanmar football clubs. Live video will be available only for events covered by written digital/OTT distribution permission for the Myanmar territory. A worldwide catalogue does not mean worldwide live-streaming rights.

## Free-first development approach

GoalStream will be built and tested using free tools and free service tiers wherever possible. Do not introduce paid subscriptions, paid APIs, paid hosting, or paid developer tools as prerequisites for the initial build.

Initial approach:
- Keep the application deployable on an available free hosting tier.
- Prefer local/static competition catalogue data and open-source libraries while the directory is being developed.
- Use free database or authentication tiers only when needed, and keep the app usable in development without requiring paid services.
- Build the admin and catalogue workflows before connecting any live broadcast provider.
- Keep API keys and provider secrets on the server; never expose secrets in browser code.
- Clearly identify free-tier limits and avoid silently switching to a paid plan.

Free development does not grant permission to retransmit matches. Live video must still use a feed that GoalStream is authorised to distribute in Myanmar. Until an authorised feed is connected, the app should continue to show a safe unavailable/coming-soon state rather than an unlicensed stream.

## Football data architecture

- `src/data/competitions.ts` is the typed, free local starter catalogue. Every competition has a stable internal ID, country, region, tier, category and seed-data status.
- `src/footballData.ts` is the local-first data access layer. Search and region filters run locally without API keys, paid services or network calls.
- The data layer defines typed entities for teams, matches and league standings, plus a `FootballDataProvider` interface so a legitimate provider can be connected later without rewriting the UI.
- Team, match and standings collections intentionally start empty. Do not invent fixtures, scores, tables, team membership or live status. Populate them only from verified data.
- Competition directory entries do not confer broadcast rights. The separate streaming API remains fail-closed until Myanmar-territory rights are verified.

## League directory

- The app includes a free local starter directory of domestic leagues and continental competitions across Europe, Asia, Africa, North America, South America and Oceania.
- Users can search by league/country and filter by region.
- Myanmar football clubs are excluded.
- This curated starter list is not yet an exhaustive authoritative catalogue of every division worldwide; expand it incrementally without a paid data API.
- Directory visibility does not imply streaming rights. Playback remains fail-closed until Myanmar-territory rights and an authorised feed are configured.

## Guest, Premium and Admin accounts

- Browsing the worldwide competition catalogue and using free viewing does not require an account.
- Premium is optional: users sign in with Google only when they want an ad-free subscription. Subscription checkout and payment verification are not connected yet, so signing in alone does not activate Premium.
- Admin access uses Google sign-in and is restricted to `ronalddeartimiscollins@gmail.com` plus an explicit `admin` role in Supabase.
- The app uses Supabase Auth's Google OAuth provider. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in Vercel (and local development) after creating a Supabase project and enabling Google in Authentication → Providers.
- Add the app's origin to Supabase Auth URL Configuration. In Google Cloud OAuth credentials, add the app origin as an authorised JavaScript origin and the Supabase project's callback URL as an authorised redirect URI.
- Run `supabase/migrations/20261205000100_user_roles.sql` in the Supabase SQL Editor. The administrator must sign in with Google once before running the final bootstrap INSERT in that SQL file (or run the whole script again after first sign-in).
- The `user_roles` table permits authenticated users to read only their own role. Client-side role changes are not allowed; assign Premium roles only from a trusted server/payment webhook or the Supabase SQL Editor.
- **Important prototype limitation:** custom competition/team/match CRUD still uses browser local storage. The login gate is not a replacement for server-side authorisation of admin data operations. Before public launch, move admin records to a database with strict RLS/protected server routes and audit logging.
- Adding a match record does not publish it as an authorised broadcast. Broadcast publication remains a separate rights-reviewed workflow.

## Run locally

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
npm run preview
```

## Deploy to Vercel

1. Import this GitHub repository in Vercel.
2. Framework preset: **Vite**.
3. Build command: `npm run build`.
4. Output directory: `dist`.
5. Deploy.

## Current streaming MVP status

- Viewer navigation has been refocused around **Home / Watch / Schedule / News / Profile**.
- The HLS player uses HLS.js in browsers without native HLS support and native HLS where available.
- The player requests a playback URL from `GET /api/streams/:eventId/playback`. The server must check the event's rights status and return a short-lived playback URL.
- The broadcast schedule is requested from `GET /api/streams`. Only events with `rightsStatus: "approved"` are displayed.
- No real stream, match listing, or broadcast rights are fabricated. The current Vercel API handlers deliberately return an empty schedule and deny playback; they are fail-closed placeholders until a rights-cleared feed, database and provider integration are configured.

## Backend API contracts to implement

### `GET /api/streams`

Return:

```json
{
  "events": [
    {
      "id": "event-id",
      "title": "Match title",
      "competition": "Competition",
      "startsAt": "2026-12-05T14:00:00Z",
      "status": "upcoming",
      "rightsStatus": "approved"
    }
  ]
}
```

Allowed status values: `upcoming`, `live`, `ended`. The catalogue may describe competitions worldwide, but only return live/upcoming broadcast events whose rights have been reviewed and approved for GoalStream's Myanmar distribution territory. Do not include Myanmar football clubs.

### `GET /api/streams/:eventId/playback`

Return `{ "playbackUrl": "https://..." }` only after verifying:
- the event exists and is currently available;
- the rights agreement covers Myanmar, the platform, the date and the requested distribution mode;
- the stream is active;
- the playback URL is valid and, where supported, short-lived/signed.

Return 404 or 410 when no approved stream is available. Never put provider API secrets, stream keys, signing secrets, or admin credentials in browser code or `VITE_*` variables.

## Rights and compliance gate

Before publishing any match, retain written evidence of the rights holder's permission covering:
- Myanmar territory and any geo-restrictions;
- live digital/OTT streaming on web and mobile;
- free, ad-supported distribution and sponsor categories;
- live, replay, highlights, clips, archive and promotional use (each explicitly granted);
- term, competition/match list, sublicensing, production responsibilities and takedown process.

Do not restream a TV channel, paid service, social-media feed or third-party link without explicit authorisation. Confirm applicable Myanmar broadcasting, online-service, copyright, advertising and data-protection requirements with local counsel and the relevant authorities before public launch.

## Recommended pilot

Start with a small set of non-Myanmar competitions for which GoalStream can secure a clean, authorised feed for Myanmar. Use a private test audience, measure playback startup, buffering, data usage and delivery cost on Myanmar mobile networks, then expand competition by competition. For every league, identify the actual Myanmar-territory rights holder or authorised sub-licensor before publishing live video.

## PWA

The app includes a web app manifest and service worker via `vite-plugin-pwa`. On supported Android browsers, use the browser's **Install app** / **Add to Home screen** option after deployment over HTTPS.

## Important tasks to complete before the next public release

These four items are tracked as open release tasks. Do not mark an item complete until its acceptance checks pass in production.

| Task | Status | Completion checks |
|---|---|---|
| Automatic Live Sync | In progress | Secure Supabase Cron/Vault invocation is active and the live sync endpoint has passed a test (25 fixtures processed); the recurring run history and failure monitoring still need verification. Current cadence: every 2 hours to reserve API budget for logo batches. |
| Team Logos (220 currently missing) | In progress | 220 active teams currently lack crest URLs. A daily provider batch is scheduled, but the first test batch did not resolve the initial league-name matches; improve matching and verify each batch before completion. |
| League Logos (49 currently missing) | In progress | 19 of 68 active competitions now have logo URLs based on existing verified provider IDs. The remaining 49 need verified provider mappings or a documented fallback. |
| Match Events | In progress | The Edge Function successfully fetched and stored one event for a provider-linked match; the admin control and match-centre event display are committed to GitHub but await a successful production deployment. |

### Implementation safeguards

- Keep provider credentials server-side; never expose API keys in browser bundles or public environment variables.
- Respect the GoalStream API request safety budget. Event sync is on-demand for one selected match rather than automatically requesting events for every fixture.
- Automatic Live Sync must use a secure server-side scheduler and authenticated function invocation. Do not use a publishable/anon key as a service credential.
- Logo URLs and provider IDs must be sourced from verified mappings; do not guess team or competition IDs.
- Keep all four tasks open until the production deployment and the relevant database/UI checks are verified.
