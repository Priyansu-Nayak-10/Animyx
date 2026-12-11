# Animyx

Dark cinematic anime tracker & discovery web app built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, **AniList GraphQL API**, and **Supabase**.

## Data Source & Rate Limiting

- **Data source**: Server-only GraphQL client (`src/lib/anilist/client.ts`) calling `POST https://graphql.anilist.co` (no API key required). The browser never calls AniList directly; `/api/search`, `/api/discover`, and `/api/schedule` proxy search, explore filtering, and schedule requests, `/api/dubs` serves batched MyDubList (CC BY 4.0) English dub status lookups, and `/api/cron/check` and `/api/telegram/webhook` handle background alerts and Telegram callbacks.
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
   - `NEXT_PUBLIC_CONTACT_EMAIL` *(optional)* — public contact email shown on `/contact`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
   - `CRON_SECRET` (random secret for `/api/cron/check`)
   - `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`
   - `DEBUG_LOGS` *(optional, default `false`)* — set to `'true'` for server-side AniList timing logs
3. Initialize the database in **Supabase Dashboard -> SQL Editor** in this exact order:
   - *(Optional, destructive)* `supabase/reset.sql` — **Warning:** drops all Animyx tables, triggers, and data; run ONLY when wiping everything for a fresh start.
   - `supabase/migrations/0001_init.sql`
   - `supabase/migrations/0002_notifications.sql`
   - `supabase/migrations/0003_synopsis_metadata.sql`
   - `supabase/migrations/0004_indexes.sql`
   - `supabase/migrations/0005_profile_redesign.sql`
   - `supabase/migrations/0006_security_hardening.sql`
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

## Scheduling & Telegram Setup (Vercel + External Scheduler)

1. Add all variables from `.env.example` in **Vercel -> Project Settings -> Environment Variables**.
2. Register the Telegram webhook once after deploying:
   ```bash
   npm run telegram:set-webhook
   ```
3. Set up two external cron jobs (e.g. **cron-job.org**) with header `Authorization: Bearer <CRON_SECRET>`:
   - **Episodes & Release-Day Job** (every 30 minutes, `*/30 * * * *`):
     `POST https://<your-app-domain>/api/cron/check?job=episodes`
     *(DB-first: only queries AniList for anime whose `next_airing_at` has passed.)*
   - **Daily Sync & Upcoming Date Job** (once daily, e.g. `0 6 * * *`):
     `POST https://<your-app-domain>/api/cron/check?job=daily`
     *(Refreshes `next_airing_at`, `FINISHED` status, and upcoming release dates.)*

*(Manual trigger workflow `.github/workflows/check-alerts.yml` also remains available via `workflow_dispatch`.)*
