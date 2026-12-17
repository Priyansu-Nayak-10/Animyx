-- 0011_telegram_bot_env.sql
-- Scope Telegram links and alert delivery logs by bot environment ('dev' | 'prod').
-- Existing links default to 'prod' so the current Production bot continues uninterrupted.

ALTER TABLE public.telegram_links
  ADD COLUMN IF NOT EXISTS bot_env TEXT NOT NULL DEFAULT 'prod'
    CHECK (bot_env IN ('dev', 'prod'));

DROP INDEX IF EXISTS public.idx_telegram_links_chat_id;

CREATE UNIQUE INDEX IF NOT EXISTS idx_telegram_links_bot_chat_unique
  ON public.telegram_links (bot_env, chat_id)
  WHERE chat_id IS NOT NULL;

ALTER TABLE public.alerts
  ADD COLUMN IF NOT EXISTS bot_env TEXT NOT NULL DEFAULT 'prod'
    CHECK (bot_env IN ('dev', 'prod'));
