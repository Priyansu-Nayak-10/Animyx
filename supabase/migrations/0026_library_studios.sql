-- Additive migration: store main studio names on library_entries for full Studio Insights coverage.
-- Rollback: ALTER TABLE public.library_entries DROP COLUMN IF EXISTS studios;

ALTER TABLE public.library_entries
  ADD COLUMN IF NOT EXISTS studios text[];
