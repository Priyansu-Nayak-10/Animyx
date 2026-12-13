-- 0008_alerts_delivery_state.sql
-- Track alert delivery state so failed or crashed sends can be retried safely without duplicates.

ALTER TABLE public.alerts
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'sent'
    CHECK (status IN ('pending', 'sent', 'failed', 'expired')),
  ADD COLUMN IF NOT EXISTS attempts INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_error TEXT,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payload JSONB;

-- Existing rows were already processed before delivery tracking was added.
UPDATE public.alerts
SET sent_at = COALESCE(sent_at, created_at)
WHERE status = 'sent' AND sent_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_alerts_retry_queue
  ON public.alerts (status, claimed_at)
  WHERE status IN ('pending', 'failed');
