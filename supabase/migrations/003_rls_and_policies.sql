-- 003_rls_and_policies.sql
-- Enable Row Level Security on every table and define explicit policies

-- 1. Enable RLS on all tables
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.followed_anime ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anime_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anime_relations_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_telegram ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_link_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notification_prefs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_list_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.airing_schedule_cache ENABLE ROW LEVEL SECURITY;

-- 2. Per-user tables (authenticated owner only; NO public access on user_profiles)
CREATE POLICY "user_profiles_owner_all" ON public.user_profiles
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "user_settings_owner_all" ON public.user_settings
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "followed_anime_owner_all" ON public.followed_anime
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "notifications_owner_all" ON public.notifications
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "push_subscriptions_owner_all" ON public.push_subscriptions
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "user_recommendations_owner_all" ON public.user_recommendations
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "user_telegram_owner_all" ON public.user_telegram
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "telegram_link_tokens_owner_all" ON public.telegram_link_tokens
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "user_notification_prefs_owner_all" ON public.user_notification_prefs
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "custom_lists_owner_all" ON public.custom_lists
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "custom_list_items_owner_all" ON public.custom_list_items
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.custom_lists cl
      WHERE cl.id = custom_list_items.list_id
        AND cl.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.custom_lists cl
      WHERE cl.id = custom_list_items.list_id
        AND cl.user_id = auth.uid()
    )
  );

-- 3. Shared cache & event tables (readable by everyone/authenticated; writable only by service_role)
CREATE POLICY "airing_schedule_cache_public_read" ON public.airing_schedule_cache
  FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "anime_relations_cache_public_read" ON public.anime_relations_cache
  FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "anime_events_auth_read" ON public.anime_events
  FOR SELECT TO authenticated
  USING (true);
