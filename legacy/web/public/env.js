// Runtime frontend config fallback.
// In production, backend /env.js route (proxied via vercel.json on Vercel) overrides this file.
// For local Vite dev, set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in apps/web/.env.local
// (or run the backend on localhost:5000, which Vite proxies via /env.js).
(function setAnimyxEnv() {
  const host = String(window.location.hostname || '').toLowerCase();
  const isLocal = host === 'localhost' || host === '127.0.0.1';

  window.ENV = {
    API_BASE: isLocal ? 'http://localhost:5000/api' : '/api',
    SUPABASE_URL: '',
    SUPABASE_ANON_KEY: ''
  };
})();
