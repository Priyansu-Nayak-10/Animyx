-- 002_v2_tables.sql
-- New v2 tables: Telegram, notification preferences, custom lists, airing schedule cache

CREATE TABLE IF NOT EXISTS public.user_telegram (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  chat_id TEXT NOT NULL UNIQUE,
  username TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.telegram_link_tokens (
  token TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_telegram_link_tokens_user ON public.telegram_link_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_telegram_link_tokens_expires ON public.telegram_link_tokens (expires_at);

CREATE TABLE IF NOT EXISTS public.user_notification_prefs (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  channels JSONB NOT NULL DEFAULT '{"in_app":true,"web_push":false,"telegram":false}'::jsonb,
  events JSONB NOT NULL DEFAULT '{"new_episode":true,"premiere":true,"sequel_announced":true,"sequel_airing":true,"finished_airing":true,"dub_available":true,"schedule_delay":true,"weekly_digest":false}'::jsonb,
  quiet_hours_enabled BOOLEAN NOT NULL DEFAULT false,
  quiet_start TEXT NOT NULL DEFAULT '23:00',
  quiet_end TEXT NOT NULL DEFAULT '07:00',
  timezone TEXT NOT NULL DEFAULT 'UTC',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.custom_lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#7C3AED',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_custom_lists_user ON public.custom_lists (user_id);

CREATE TABLE IF NOT EXISTS public.custom_list_items (
  list_id UUID NOT NULL REFERENCES public.custom_lists(id) ON DELETE CASCADE,
  mal_id INT NOT NULL,
  tags TEXT[] NOT NULL DEFAULT '{}',
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (list_id, mal_id)
);

CREATE TABLE IF NOT EXISTS public.airing_schedule_cache (
  mal_id INT NOT NULL,
  anilist_id INT,
  episode INT NOT NULL,
  airing_at TIMESTAMPTZ NOT NULL,
  title TEXT NOT NULL,
  trailer_url TEXT,
  status TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (mal_id, episode)
);

CREATE INDEX IF NOT EXISTS idx_airing_schedule_cache_airing_at
  ON public.airing_schedule_cache (airing_at);
