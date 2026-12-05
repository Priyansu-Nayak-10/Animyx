# Animyx Web v2

React + TypeScript + Tailwind CSS frontend for Animyx.

## Local Development

From the repo root:
```bash
npm run dev:web-v2
```

Or inside `apps/web-v2`:
```bash
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `apps/web-v2/.env.local` (or run the API on `http://localhost:5000` so `/env.js` is proxied).

## Build & Preview

```bash
npm run build --workspace=apps/web-v2
npm run preview --workspace=apps/web-v2
npm run lint --workspace=apps/web-v2
```

## Vercel Deployment

- **Root Directory**: `apps/web-v2`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Environment Variables**: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
