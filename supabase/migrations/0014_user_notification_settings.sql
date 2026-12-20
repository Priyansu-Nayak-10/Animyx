-- 0014_user_notification_settings.sql
-- User notification preferences (final episode, quiet hours, digest) + deferred alerts + webhook rate limits.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'notify_final_episode'
  ) THEN
    ALTER TABLE public.profiles
      ADD COLUMN notify_final_episode BOOLEAN NOT NULL DEFAULT true;
    UPDATE public.profiles
      SET notify_final_episode = COALESCE(notify_new_episode, true);
  END IF;
END $$;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS quiet_start_hour SMALLINT NULL
    CHECK (quiet_start_hour IS NULL OR (quiet_start_hour >= 0 AND quiet_start_hour <= 23)),
  ADD COLUMN IF NOT EXISTS quiet_end_hour SMALLINT NULL
    CHECK (quiet_end_hour IS NULL OR (quiet_end_hour >= 0 AND quiet_end_hour <= 23)),
  ADD COLUMN IF NOT EXISTS digest_frequency TEXT NOT NULL DEFAULT 'off'
    CHECK (digest_frequency IN ('off', 'daily', 'weekly')),
  ADD COLUMN IF NOT EXISTS last_digest_sent_at TIMESTAMPTZ NULL;

ALTER TABLE public.alerts
  ADD COLUMN IF NOT EXISTS deliver_after TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_alerts_status_deliver_after
  ON public.alerts (status, deliver_after)
  WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.telegram_rate_limits (
  bot_env TEXT NOT NULL CHECK (bot_env IN ('dev', 'prod')),
  chat_id TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  request_count INT NOT NULL DEFAULT 1,
  warned_at TIMESTAMPTZ NULL,
  PRIMARY KEY (bot_env, chat_id)
);

ALTER TABLE public.telegram_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.telegram_rate_limits FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.check_telegram_rate_limit(
  p_bot_env TEXT,
  p_chat_id TEXT,
  p_window_sec INT DEFAULT 60,
  p_max_requests INT DEFAULT 20
)
RETURNS TABLE (allowed BOOLEAN, should_warn BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_window INTERVAL := make_interval(secs => GREATEST(1, p_window_sec));
  v_row public.telegram_rate_limits%ROWTYPE;
BEGIN
  INSERT INTO public.telegram_rate_limits (bot_env, chat_id, window_start, request_count, warned_at)
  VALUES (p_bot_env, p_chat_id, v_now, 1, NULL)
  ON CONFLICT (bot_env, chat_id) DO UPDATE
    SET
      request_count = CASE
        WHEN public.telegram_rate_limits.window_start + v_window <= v_now THEN 1
        ELSE public.telegram_rate_limits.request_count + 1
      END,
      window_start = CASE
        WHEN public.telegram_rate_limits.window_start + v_window <= v_now THEN v_now
        ELSE public.telegram_rate_limits.window_start
      END,
      warned_at = CASE
        WHEN public.telegram_rate_limits.window_start + v_window <= v_now THEN NULL
        ELSE public.telegram_rate_limits.warned_at
      END
  RETURNING * INTO v_row;

  IF v_row.request_count <= p_max_requests THEN
    RETURN QUERY SELECT true, false;
    RETURN;
  END IF;

  IF v_row.warned_at IS NULL THEN
    UPDATE public.telegram_rate_limits
      SET warned_at = v_now
      WHERE bot_env = p_bot_env AND chat_id = p_chat_id;
    RETURN QUERY SELECT false, true;
    RETURN;
  END IF;

  RETURN QUERY SELECT false, false;
END;
$$;

REVOKE ALL ON FUNCTION public.check_telegram_rate_limit(TEXT, TEXT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_telegram_rate_limit(TEXT, TEXT, INT, INT) TO service_role;
