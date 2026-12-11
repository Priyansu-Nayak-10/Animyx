-- Persistent fallback caches for WeeklyAiringSchedule and AnimeUpdates
-- Prevents empty/error screens when AniList is slow or rate-limiting.

CREATE TABLE IF NOT EXISTS public.airing_schedule_cache (
  cache_key text PRIMARY KEY,
  payload jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.anime_updates_cache (
  cache_key text PRIMARY KEY,
  payload jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.airing_schedule_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anime_updates_cache ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "airing_schedule_cache_public_read" ON public.airing_schedule_cache;
CREATE POLICY "airing_schedule_cache_public_read"
  ON public.airing_schedule_cache
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "anime_updates_cache_public_read" ON public.anime_updates_cache;
CREATE POLICY "anime_updates_cache_public_read"
  ON public.anime_updates_cache
  FOR SELECT
  USING (true);
