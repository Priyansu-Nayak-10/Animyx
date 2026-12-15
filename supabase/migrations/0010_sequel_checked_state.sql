-- 0010_sequel_checked_state.sql
-- Distinguish "never checked for sequels" (sequels_checked_at IS NULL) from "checked, 0 sequels".

ALTER TABLE public.anime_watch_state
  ADD COLUMN IF NOT EXISTS sequels_checked_at TIMESTAMPTZ;

-- Rows that already have non-empty known_sequel_ids were genuinely checked.
-- Rows with NULL or empty '{}' remain sequels_checked_at = NULL so their next check records baseline silently.
UPDATE public.anime_watch_state
SET sequels_checked_at = COALESCE(last_checked_at, NOW())
WHERE known_sequel_ids IS NOT NULL
  AND cardinality(known_sequel_ids) > 0
  AND sequels_checked_at IS NULL;
