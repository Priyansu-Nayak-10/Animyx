-- reset.sql
-- Drops all Animyx app tables, functions, and triggers for a clean AniList schema start.
-- Run this first in Supabase SQL Editor, then run supabase/migrations/0001_init.sql.

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();
DROP FUNCTION IF EXISTS public.get_user_profile_stats(UUID);

DROP TABLE IF EXISTS public.list_items CASCADE;
DROP TABLE IF EXISTS public.lists CASCADE;
DROP TABLE IF EXISTS public.alerts CASCADE;
DROP TABLE IF EXISTS public.anime_watch_state CASCADE;
DROP TABLE IF EXISTS public.telegram_links CASCADE;
DROP TABLE IF EXISTS public.wishlist CASCADE;
DROP TABLE IF EXISTS public.library_entries CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;
