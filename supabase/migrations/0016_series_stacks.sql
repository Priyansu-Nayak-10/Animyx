-- 0016_series_stacks.sql
-- Stacked Seasons (Completed tab) shared chain cache + per-user overrides/preferences.
-- Do NOT alter Telegram alerts, anime_watch_state, or existing library_entries rows.

-- 1. Shared series metadata (written ONLY by server via service_role; readable by authenticated users)
CREATE TABLE IF NOT EXISTS public.anime_series (
  root_anilist_id INT PRIMARY KEY,
  title TEXT NOT NULL,
  chain_status TEXT NOT NULL CHECK (chain_status IN ('complete', 'incomplete', 'oversized', 'error')),
  has_ongoing BOOLEAN NOT NULL DEFAULT false,
  member_count INT NOT NULL DEFAULT 0,
  released_season_count INT NOT NULL DEFAULT 0,
  last_refreshed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  next_refresh_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '14 days')
);

CREATE INDEX IF NOT EXISTS idx_anime_series_status_refresh
  ON public.anime_series (chain_status, has_ongoing, next_refresh_at ASC);

-- 2. Shared series members (ONLY rows from complete chains are ever inserted here)
-- anilist_id is plainly unique across all finalized series chains.
CREATE TABLE IF NOT EXISTS public.anime_series_members (
  anilist_id INT PRIMARY KEY,
  series_root_id INT NOT NULL REFERENCES public.anime_series(root_anilist_id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  format TEXT,
  raw_status TEXT,
  episodes INT,
  year INT,
  start_date_key INT,
  image_url TEXT,
  position INT NOT NULL,
  is_main_season BOOLEAN NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_anime_series_members_root_pos
  ON public.anime_series_members (series_root_id, position ASC);

-- 3. Per-user "Remove from stack" overrides keyed by (user_id, anilist_id)
-- Keyed by anilist_id (NOT series_root_id) so overrides survive root ID changes when prequels appear.
CREATE TABLE IF NOT EXISTS public.user_series_overrides (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  anilist_id INT NOT NULL,
  excluded_from_stack BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, anilist_id)
);

CREATE INDEX IF NOT EXISTS idx_user_series_overrides_user
  ON public.user_series_overrides (user_id);

-- 4. Per-user library display preferences (used in Stage 2; localStorage fallback supported)
CREATE TABLE IF NOT EXISTS public.user_library_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  stack_seasons BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Row Level Security
ALTER TABLE public.anime_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anime_series_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_series_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_library_preferences ENABLE ROW LEVEL SECURITY;

-- Shared tables: server-only writes, authenticated read-only
REVOKE INSERT, UPDATE, DELETE ON public.anime_series FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.anime_series_members FROM anon, authenticated;

DROP POLICY IF EXISTS "anime_series_authenticated_read" ON public.anime_series;
CREATE POLICY "anime_series_authenticated_read"
  ON public.anime_series
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "anime_series_members_authenticated_read" ON public.anime_series_members;
CREATE POLICY "anime_series_members_authenticated_read"
  ON public.anime_series_members
  FOR SELECT TO authenticated
  USING (true);

-- Per-user tables: users can only read/write their own rows
DROP POLICY IF EXISTS "user_series_overrides_own_all" ON public.user_series_overrides;
CREATE POLICY "user_series_overrides_own_all"
  ON public.user_series_overrides
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_library_preferences_own_all" ON public.user_library_preferences;
CREATE POLICY "user_library_preferences_own_all"
  ON public.user_library_preferences
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 6. Atomic server-only helper to replace a complete chain cleanly.
-- Safely replaces old series rows if an earlier prequel changes the root ID,
-- without touching user_series_overrides.
CREATE OR REPLACE FUNCTION public.replace_anime_series_chain(
  p_root_anilist_id INT,
  p_title TEXT,
  p_has_ongoing BOOLEAN,
  p_released_season_count INT,
  p_next_refresh_at TIMESTAMPTZ,
  p_members JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_member_ids INT[];
  v_old_roots INT[];
BEGIN
  IF p_members IS NULL OR jsonb_typeof(p_members) <> 'array' OR jsonb_array_length(p_members) = 0 THEN
    RAISE EXCEPTION 'p_members must be a non-empty JSON array';
  END IF;

  SELECT ARRAY_AGG((elem->>'anilist_id')::INT)
    INTO v_member_ids
  FROM jsonb_array_elements(p_members) AS elem;

  -- Collect any old series roots that previously owned any of these member IDs
  SELECT ARRAY_AGG(DISTINCT series_root_id)
    INTO v_old_roots
  FROM public.anime_series_members
  WHERE anilist_id = ANY(v_member_ids);

  -- Remove old member rows claiming any of these anilist_ids (prevents unique conflicts)
  DELETE FROM public.anime_series_members
  WHERE anilist_id = ANY(v_member_ids);

  -- Remove old series rows that are no longer referenced by any member (e.g. old root replaced by prequel)
  IF v_old_roots IS NOT NULL THEN
    DELETE FROM public.anime_series s
    WHERE s.root_anilist_id = ANY(v_old_roots)
      AND s.root_anilist_id <> p_root_anilist_id
      AND NOT EXISTS (
        SELECT 1 FROM public.anime_series_members m
        WHERE m.series_root_id = s.root_anilist_id
      );
  END IF;

  -- Upsert the new finalized series header
  INSERT INTO public.anime_series (
    root_anilist_id,
    title,
    chain_status,
    has_ongoing,
    member_count,
    released_season_count,
    last_refreshed_at,
    next_refresh_at
  )
  VALUES (
    p_root_anilist_id,
    p_title,
    'complete',
    p_has_ongoing,
    jsonb_array_length(p_members),
    p_released_season_count,
    NOW(),
    p_next_refresh_at
  )
  ON CONFLICT (root_anilist_id) DO UPDATE SET
    title = EXCLUDED.title,
    chain_status = 'complete',
    has_ongoing = EXCLUDED.has_ongoing,
    member_count = EXCLUDED.member_count,
    released_season_count = EXCLUDED.released_season_count,
    last_refreshed_at = NOW(),
    next_refresh_at = EXCLUDED.next_refresh_at;

  -- Replace members for this root cleanly
  DELETE FROM public.anime_series_members
  WHERE series_root_id = p_root_anilist_id;

  INSERT INTO public.anime_series_members (
    anilist_id,
    series_root_id,
    title,
    format,
    raw_status,
    episodes,
    year,
    start_date_key,
    image_url,
    position,
    is_main_season
  )
  SELECT
    (elem->>'anilist_id')::INT,
    p_root_anilist_id,
    elem->>'title',
    NULLIF(elem->>'format', ''),
    NULLIF(elem->>'raw_status', ''),
    NULLIF(elem->>'episodes', '')::INT,
    NULLIF(elem->>'year', '')::INT,
    NULLIF(elem->>'start_date_key', '')::INT,
    NULLIF(elem->>'image_url', ''),
    (elem->>'position')::INT,
    COALESCE((elem->>'is_main_season')::BOOLEAN, false)
  FROM jsonb_array_elements(p_members) AS elem;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_anime_series_chain(INT, TEXT, BOOLEAN, INT, TIMESTAMPTZ, JSONB)
  FROM PUBLIC, anon, authenticated;
