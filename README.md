# Animyx

Dark cinematic anime tracker & discovery web app built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, **Jikan API v4**, and **Supabase**.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your Supabase credentials:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```
3. Run the database migration in your Supabase project:
   - Open **Supabase Dashboard -> SQL Editor**
   - Paste and run `supabase/migrations/0001_init.sql`
4. Start the local dev server:
   ```bash
   npm run dev
   ```

## Deploy to Vercel

1. Import this repository in Vercel (Framework Preset: **Next.js**).
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in **Project Settings -> Environment Variables**.
3. Add your Vercel URL (`https://your-app.vercel.app/**`) to **Supabase -> Authentication -> URL Configuration -> Redirect URLs**.
4. Deploy.
