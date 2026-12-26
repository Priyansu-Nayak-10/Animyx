# Animyx

Dark cinematic anime tracker & discovery web app built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **AniList GraphQL API**, and **Supabase** (`Home`, `Explore`, `Calendar`, `Library`, `Updates`, and `Profile`).

## Data Source & Rate Limiting

- **Data source**: Server-only GraphQL client (`src/lib/anilist/client.ts`) calling `POST https://graphql.anilist.co` (no API key required). The browser never calls AniList directly; `/api/search`, `/api/discover`, and `/api/schedule` proxy search, explore filtering, and schedule requests, `/api/dubs` serves batched MyDubList (CC BY 4.0) English dub status lookups, `/api/series/refresh` refreshes ongoing series chains, and `/api/cron/check`, `/api/cron/digest`, `/api/cron/watchdog`, and `/api/telegram/webhook/[botEnv]` handle background alerts and Telegram callbacks.
- **Rate-limit & caching**: Enforces at least `700ms` between request start times and max `2` concurrent in-flight requests, with a `9000ms` timeout, up to 2 retries (`500ms`, `1200ms` + jitter, honoring `Retry-After` up to 30s), Next.js `unstable_cache` (1h trending/season, 24h detail, 6h recommendations, 5m schedule/search/watch-check, 7d genres), and an in-memory stale-response fallback.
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
   - `NEXT_PUBLIC_CONTACT_EMAIL` *(optional)* — public contact email shown on `/contact`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
   - `CRON_SECRET` (shared secret for `/api/cron/*` and `/api/series/refresh`)
   - `ADMIN_USER_IDS` (comma-separated Supabase admin user UUIDs, server-only)
   - `TELEGRAM_PROD_BOT_TOKEN`, `TELEGRAM_PROD_BOT_USERNAME`, `TELEGRAM_PROD_WEBHOOK_SECRET`
   - `TELEGRAM_DEV_BOT_TOKEN`, `TELEGRAM_DEV_BOT_USERNAME`, `TELEGRAM_DEV_WEBHOOK_SECRET`, `DEV_TELEGRAM_CHAT_ID`
   - *(Legacy fallback names `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` are also supported.)*
   - `DEBUG_LOGS` *(optional, default `false`)* — set to `'true'` for server-side AniList timing logs
3. Apply migrations in **Supabase Dashboard -> SQL Editor** in numeric order:
   - `supabase/migrations/0001_init.sql` through `supabase/migrations/0024_cleanup_unused_rpc_and_dropped_status.sql`
4. Start the local dev server:
   ```bash
   npm run dev
   ```

## Authentication & Supabase Setup

- **Auth routes**: `/login`, `/signup`, `/forgot-password`, `/reset-password`, and `/auth/callback` (server-side PKCE / OTP exchange).
- **Supabase Dashboard → Authentication → URL Configuration**:
  - **Site URL**: `https://animyx-ani.vercel.app` (or your production domain)
  - **Redirect URLs**: Add `https://animyx-ani.vercel.app/auth/callback`, `https://animyx-ani.vercel.app/**`, `http://localhost:3000/auth/callback`, and `http://localhost:3000/**`.
- **Supabase Dashboard → Authentication → Providers → Email**: Email confirmation can be ON (shows check-email screen) or OFF (signs in immediately).

## Scheduling & Telegram Setup (Vercel + GitHub Workflows / External Cron)

1. Add all variables from `.env.example` in **Vercel -> Project Settings -> Environment Variables**.
2. Register the Telegram webhook(s) once after deploying:
   ```bash
   npm run telegram:set-webhook:prod
   npm run telegram:set-webhook:dev
   ```
3. Scheduled jobs (via `.github/workflows/check-alerts.yml`, `digest.yml`, `watchdog.yml` and Supabase Cron `pg_cron` + `pg_net`) call with header `Authorization: Bearer <CRON_SECRET>` (or Supabase Vault secrets `app_url` and `cron_secret`):
   - **Episodes & Release-Day Job** (Supabase Cron `*/10 * * * *`, every 10 minutes): `POST <app_url>/api/cron/check?job=episodes`
   - **Sequels Job** (Supabase Cron `30 3,15 * * *`, 9:00 AM and 9:00 PM IST / 03:30 and 15:30 UTC): `POST <app_url>/api/cron/check?job=sequels`
   - **Dubs Job** (Supabase Cron `30 3,15 * * *`, 9:00 AM and 9:00 PM IST / 03:30 and 15:30 UTC): `POST <app_url>/api/cron/check?job=dubs`
   - **Daily Sync & Upcoming Date Job** (GitHub Actions `0 6 * * *`): `POST <app_url>/api/cron/check?job=daily`
   - **Series Stacks Daily Refresh** (GitHub Actions `0 6 * * *`): `POST <app_url>/api/series/refresh`
   - **Hourly Digest & Monthly PTW Reminder** (GitHub Actions `0 * * * *`): `POST <app_url>/api/cron/digest`
   - **Cron Watchdog** (GitHub Actions `*/30 * * * *`): `POST <app_url>/api/cron/watchdog`

## Brand Assets

- `public/brand/logo.png` — master high-resolution Animyx logo source.
- `public/brand/logo-dev-512.png` — 512×512 Developer Telegram bot avatar.
