-- 0003_alerts.sql
-- Phase 3 (Alerts): alerts dedupe, anime_watch_state, telegram_links, profiles.timezone

-- 1. Alerts table enhancements & dedupe key
ALTER TABLE public.alerts
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS dedupe_key TEXT NOT NULL DEFAULT '';

DO $$
BEGIN
  ALTER TABLE public.alerts
    ADD CONSTRAINT alerts_type_check
    CHECK (type IN ('new_release', 'next_season', 'finished_airing'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_alerts_dedupe_unique
  ON public.alerts (user_id, type, mal_id, dedupe_key);

-- Replace broad policy with select/update/delete only (server inserts via service_role)
DROP POLICY IF EXISTS "alerts_own_all" ON public.alerts;

CREATE POLICY "alerts_own_select" ON public.alerts
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "alerts_own_update" ON public.alerts
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "alerts_own_delete" ON public.alerts
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- 2. Server-only anime_watch_state (RLS enabled, no client policies)
CREATE TABLE IF NOT EXISTS public.anime_watch_state (
  mal_id INT PRIMARY KEY,
  last_status TEXT,
  last_sequel_mal_id INT,
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_anime_watch_state_checked
  ON public.anime_watch_state (last_checked_at ASC);

ALTER TABLE public.anime_watch_state ENABLE ROW LEVEL SECURITY;

-- 3. Telegram links (user can read own row; only server writes via service_role)
CREATE TABLE IF NOT EXISTS public.telegram_links (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  chat_id TEXT,
  link_token TEXT,
  link_token_expires_at TIMESTAMPTZ,
  linked_at TIMESTAMPTZ,
  send_enabled BOOLEAN NOT NULL DEFAULT true
);

CREATE INDEX IF NOT EXISTS idx_telegram_links_token
  ON public.telegram_links (link_token)
  WHERE link_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_telegram_links_chat_id
  ON public.telegram_links (chat_id)
  WHERE chat_id IS NOT NULL;

ALTER TABLE public.telegram_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "telegram_links_own_select" ON public.telegram_links
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- 4. Profiles timezone default null
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS timezone TEXT DEFAULT NULL;

ALTER TABLE public.profiles
  ALTER COLUMN timezone DROP NOT NULL,
  ALTER COLUMN timezone SET DEFAULT NULL;
