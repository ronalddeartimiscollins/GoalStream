# GoalStream

A mobile-first football companion built with React, TypeScript, Vite and Tailwind CSS.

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

## Current data status

The included fixtures and editorial cards are clearly labelled demo content for UI preview only. No fabricated values are presented as verified live results. Connect a licensed football data provider through a server-side API route before enabling live scores. Keep provider API keys in Vercel Environment Variables; never commit secrets to this repository.

## PWA

The app includes a web app manifest and service worker via `vite-plugin-pwa`. On supported Android browsers, use the browser's **Install app** / **Add to Home screen** option after deployment over HTTPS.

## Next integration

Add a server-side Vercel Function (for example, `api/fixtures.ts`) that calls your chosen football data provider. Store the provider key in an environment variable and adapt the response to the `Match` type in `src/data.ts`.