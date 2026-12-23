-- 0018_drop_legacy_list_tables.sql
-- Drop unused legacy tables (list_items -> lists -> wishlist) without CASCADE.
-- All three tables are empty and no views, functions, triggers, or other tables reference them.
-- Note: list_items is dropped before lists because list_items.list_id references lists(id).

DROP POLICY IF EXISTS "list_items_own_all" ON public.list_items;
DROP TABLE IF EXISTS public.list_items;

DROP POLICY IF EXISTS "lists_own_all" ON public.lists;
DROP TABLE IF EXISTS public.lists;

DROP POLICY IF EXISTS "wishlist_own_all" ON public.wishlist;
DROP TABLE IF EXISTS public.wishlist;
