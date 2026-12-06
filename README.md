# Animyx v2

Personal anime tracker, airing calendar, and analytics platform built on a clean Vercel + Supabase architecture.

- **Frontend (`apps/web-v2`)**: Vite, React 19, TypeScript, Tailwind CSS v4, React Router, TanStack Query, and Framer Motion.
- **API (`api/`)**: Vercel Serverless Functions (`api/health.ts`, etc.) using `SUPABASE_SERVICE_KEY` server-side only.
- **Database & Auth (`supabase/`)**: Fresh PostgreSQL schema with strict Row Level Security, `is_username_available` RPC, signup triggers, and Realtime on `notifications`.
- **Legacy Reference (`legacy/`)**: Archived v1 frontend/backend (tag `legacy-v1`) kept only for porting; excluded from builds and deployments.

Run `npm install` then `npm run dev` to start `apps/web-v2`, `npm run build` to build, and `npm run typecheck:api` to check `api/`.
