-- 0021_cron_job_locks.sql
-- Per-job DB lease for cron endpoints (episodes, daily, digest) with automatic expiry.
-- Server-only (service_role); all anon/authenticated access revoked.

CREATE TABLE IF NOT EXISTS public.cron_job_locks (
  job TEXT PRIMARY KEY,
  owner_token TEXT NOT NULL,
  locked_until TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.cron_job_locks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cron_job_locks FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.cron_job_locks TO service_role;

CREATE OR REPLACE FUNCTION public.acquire_cron_job_lock(
  p_job TEXT,
  p_owner_token TEXT,
  p_lease_ms INTEGER DEFAULT 90000
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_expires TIMESTAMPTZ := v_now + (GREATEST(5000, p_lease_ms) || ' milliseconds')::INTERVAL;
  v_acquired BOOLEAN := false;
BEGIN
  INSERT INTO public.cron_job_locks (job, owner_token, locked_until, updated_at)
  VALUES (p_job, p_owner_token, v_expires, v_now)
  ON CONFLICT (job) DO UPDATE
    SET owner_token = EXCLUDED.owner_token,
        locked_until = EXCLUDED.locked_until,
        updated_at = EXCLUDED.updated_at
    WHERE public.cron_job_locks.locked_until <= v_now
  RETURNING true INTO v_acquired;

  RETURN COALESCE(v_acquired, false);
END;
$$;

REVOKE ALL ON FUNCTION public.acquire_cron_job_lock(TEXT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acquire_cron_job_lock(TEXT, TEXT, INTEGER) TO service_role;

CREATE OR REPLACE FUNCTION public.release_cron_job_lock(
  p_job TEXT,
  p_owner_token TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.cron_job_locks
  WHERE job = p_job AND owner_token = p_owner_token;
END;
$$;

REVOKE ALL ON FUNCTION public.release_cron_job_lock(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_cron_job_lock(TEXT, TEXT) TO service_role;
