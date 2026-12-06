# Animyx

Dark cinematic anime tracker & discovery web app built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, **Jikan API v4**, and **Supabase**.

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
3. Run the database migrations in **Supabase Dashboard -> SQL Editor** in order:
   - `supabase/migrations/0001_init.sql`
   - `supabase/migrations/0002_tracking.sql`
   - `supabase/migrations/0003_alerts.sql`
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

## Testing Alerts

- **Trigger change detection manually**:
  ```bash
  curl -X POST -H "Authorization: Bearer YOUR_CRON_SECRET" https://your-app.vercel.app/api/cron/check
  ```
- **Simulate an in-app alert locally**:
  On `/alerts` in development (`NODE_ENV !== 'production'`), click **+ Simulate Dev Alert** to insert a sample alert for the signed-in user.
