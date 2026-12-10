-- 0004_indexes.sql
-- Add composite index on library_entries(user_id, status) for filtered library and cron queries.

CREATE INDEX IF NOT EXISTS idx_library_entries_user_status
  ON public.library_entries (user_id, status);
