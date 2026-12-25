-- 0023_sequels_dubs_cron_jobs.sql
-- Allow 'sequels' and 'dubs' in cron_job_runs and track last_checked_at on dub_watches.

ALTER TABLE public.cron_job_runs
  DROP CONSTRAINT IF EXISTS cron_job_runs_job_check;

ALTER TABLE public.cron_job_runs
  ADD CONSTRAINT cron_job_runs_job_check
  CHECK (job IN ('episodes', 'daily', 'all', 'digest', 'watchdog', 'sequels', 'dubs'));

ALTER TABLE public.dub_watches
  ADD COLUMN IF NOT EXISTS last_checked_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_dub_watches_last_checked_at
  ON public.dub_watches (last_checked_at ASC NULLS FIRST);
