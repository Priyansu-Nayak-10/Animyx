-- Migration 0020: Persistent resumable cache & cross-instance rate-limit coordination
-- for Studios & Creators work lists. Server-only (service_role); all anon/authenticated access revoked.

CREATE TABLE IF NOT EXISTS public.entity_works_cache (
  entity_type TEXT NOT NULL CHECK (entity_type IN ('studio', 'creator')),
  entity_id INTEGER NOT NULL CHECK (entity_id > 0),
  works JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_works INTEGER NOT NULL DEFAULT 0,
  is_finished BOOLEAN NOT NULL DEFAULT false,
  is_complete_list BOOLEAN NOT NULL DEFAULT false,
  works_updated_at TIMESTAMPTZ,
  pending_works JSONB NOT NULL DEFAULT '[]'::jsonb,
  pending_page INTEGER NOT NULL DEFAULT 0,
  pending_source TEXT CHECK (pending_source IN ('studio', 'character', 'staff')),
  pending_has_next BOOLEAN NOT NULL DEFAULT false,
  pending_total INTEGER NOT NULL DEFAULT 0,
  pending_started_at TIMESTAMPTZ,
  fetch_lock_until TIMESTAMPTZ,
  retry_after_until TIMESTAMPTZ,
  last_error TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (entity_type, entity_id)
);

CREATE TABLE IF NOT EXISTS public.anilist_rate_limit_state (
  id TEXT PRIMARY KEY DEFAULT 'global',
  next_allowed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  retry_after_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.anilist_rate_limit_state (id, next_allowed_at)
VALUES ('global', now())
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.entity_works_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anilist_rate_limit_state ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.entity_works_cache FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.anilist_rate_limit_state FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.entity_works_cache TO service_role;
GRANT ALL ON public.anilist_rate_limit_state TO service_role;

-- Atomically claim a global AniList entity-fetch slot across serverless instances.
CREATE OR REPLACE FUNCTION public.acquire_anilist_entity_slot(
  p_spacing_ms INTEGER DEFAULT 3500
)
RETURNS TABLE (allowed BOOLEAN, wait_ms INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_row public.anilist_rate_limit_state%ROWTYPE;
  v_gate TIMESTAMPTZ;
BEGIN
  INSERT INTO public.anilist_rate_limit_state (id, next_allowed_at, updated_at)
  VALUES ('global', v_now, v_now)
  ON CONFLICT (id) DO NOTHING;

  SELECT * INTO v_row
  FROM public.anilist_rate_limit_state
  WHERE id = 'global'
  FOR UPDATE;

  v_gate := GREATEST(v_row.next_allowed_at, COALESCE(v_row.retry_after_until, v_now));
  IF v_now < v_gate THEN
    RETURN QUERY SELECT
      false,
      GREATEST(100, CEIL(EXTRACT(EPOCH FROM (v_gate - v_now)) * 1000)::INTEGER);
    RETURN;
  END IF;

  UPDATE public.anilist_rate_limit_state
  SET next_allowed_at = v_now + (GREATEST(500, p_spacing_ms) || ' milliseconds')::INTERVAL,
      updated_at = v_now
  WHERE id = 'global';

  RETURN QUERY SELECT true, 0;
END;
$$;

REVOKE ALL ON FUNCTION public.acquire_anilist_entity_slot(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acquire_anilist_entity_slot(INTEGER) TO service_role;

-- Atomically acquire a short per-entity fetch lease so concurrent requests don't duplicate work.
CREATE OR REPLACE FUNCTION public.acquire_entity_fetch_lease(
  p_entity_type TEXT,
  p_entity_id INTEGER,
  p_lease_ms INTEGER DEFAULT 25000
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_lock_until TIMESTAMPTZ;
BEGIN
  INSERT INTO public.entity_works_cache (entity_type, entity_id, updated_at)
  VALUES (p_entity_type, p_entity_id, v_now)
  ON CONFLICT (entity_type, entity_id) DO NOTHING;

  SELECT fetch_lock_until INTO v_lock_until
  FROM public.entity_works_cache
  WHERE entity_type = p_entity_type AND entity_id = p_entity_id
  FOR UPDATE;

  IF v_lock_until IS NOT NULL AND v_lock_until > v_now THEN
    RETURN false;
  END IF;

  UPDATE public.entity_works_cache
  SET fetch_lock_until = v_now + (GREATEST(1000, p_lease_ms) || ' milliseconds')::INTERVAL,
      updated_at = v_now
  WHERE entity_type = p_entity_type AND entity_id = p_entity_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.acquire_entity_fetch_lease(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acquire_entity_fetch_lease(TEXT, INTEGER, INTEGER) TO service_role;
