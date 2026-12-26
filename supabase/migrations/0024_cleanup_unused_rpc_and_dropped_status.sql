-- 0024_cleanup_unused_rpc_and_dropped_status.sql
-- Drop unused get_user_profile_stats RPC and remove legacy 'dropped' status from library_entries.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.library_entries
    WHERE status = 'dropped'
  ) THEN
    RAISE EXCEPTION 'Aborting migration 0024: existing library_entries rows use status = ''dropped''';
  END IF;
END $$;

ALTER TABLE public.library_entries
  DROP CONSTRAINT IF EXISTS library_entries_status_check;

ALTER TABLE public.library_entries
  ADD CONSTRAINT library_entries_status_check
  CHECK (status IN ('watching', 'completed', 'plan_to_watch'));

DROP FUNCTION IF EXISTS public.get_user_profile_stats(UUID);
