# Animyx

Dark cinematic anime tracker & discovery web app built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, **AniList GraphQL API**, and **Supabase**.

## Data Source & Rate Limiting

- **Data source**: Server-only GraphQL client (`src/lib/anilist/client.ts`) calling `POST https://graphql.anilist.co` (no API key required). The browser never calls AniList directly; `/api/anilist/search`, `/api/anilist/genres`, and `/api/anilist/schedules` proxy client requests.
- **Rate-limit & caching**: Enforces at least `700ms` between request start times (~85 req/min) and max `3` concurrent in-flight requests, with a `9000ms` timeout, up to 2 retries (`500ms`, `1000ms`, honoring `Retry-After`), Next.js `unstable_cache` (1h trending/season/schedule, 24h detail, 5m search, 7d genres), and an in-memory stale-response fallback.
- **Image hosts**: `next.config.ts` allows `s4.anilist.co` and `*.anilist.co`.
- **Dev health check**: `GET /api/health/anilist` (development only) reports AniList reachability and latency.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your credentials:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_APP_URL` (`http://localhost:3000` locally, your Vercel URL in prod)
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
   - `CRON_SECRET` (random secret for `/api/cron/check`)
   - `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`
3. Reset and initialize the database in **Supabase Dashboard -> SQL Editor**:
   - First run `supabase/reset.sql` (drops old tables/functions/triggers for a clean AniList-keyed schema)
   - Then run `supabase/migrations/0001_init.sql`
4. Start the local dev server:
   ```bash
   npm run dev
   ```

## Scheduling & Telegram Setup (Vercel + GitHub Actions)

1. Add all variables from `.env.example` in **Vercel -> Project Settings -> Environment Variables**.
2. In **GitHub Repo Settings -> Secrets and variables -> Actions**, add:
   - `APP_URL`: `https://your-app.vercel.app`
   - `CRON_SECRET`: same value as Vercel's `CRON_SECRET`
   *(GitHub Actions runs `.github/workflows/check-alerts.yml` every 30 minutes; `vercel.json` runs a daily backup cron at `06:00 UTC`.)*
3. After deploying to Vercel, register the Telegram webhook once:
   ```bash
   npm run telegram:set-webhook
   ```

## Alerts (Paused)

In-app alerts and Telegram notifications are currently hidden/paused in the UI (the backend tables, `/api/cron/check`, and `src/lib/notifications/` remain in the repo). To re-enable them:
1. Restore the `schedule` trigger in `.github/workflows/check-alerts.yml` (and optionally add `crons` back to `vercel.json`).
2. Restore the `/alerts` route and navigation link in `src/components/layout/AppShell.tsx`, plus the Telegram card in `src/components/settings/SettingsClient.tsx`, and set `NEXT_PUBLIC_ALERTS_ENABLED=true`.
3. Set `CRON_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, and `TELEGRAM_WEBHOOK_SECRET` in `.env.local` and Vercel.
