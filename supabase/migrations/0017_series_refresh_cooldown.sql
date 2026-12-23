-- 0017_series_refresh_cooldown.sql
-- Persist manual series refresh cooldown timestamp per user on the server.

ALTER TABLE public.user_library_preferences
  ADD COLUMN IF NOT EXISTS last_manual_series_refresh_at TIMESTAMPTZ;
