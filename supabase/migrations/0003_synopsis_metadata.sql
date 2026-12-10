-- 0003_synopsis_metadata.sql
-- Add nullable synopsis and year columns to library_entries and list_items for hover card synopses.

ALTER TABLE public.library_entries
  ADD COLUMN IF NOT EXISTS synopsis TEXT,
  ADD COLUMN IF NOT EXISTS year INT;

ALTER TABLE public.list_items
  ADD COLUMN IF NOT EXISTS synopsis TEXT,
  ADD COLUMN IF NOT EXISTS year INT;
