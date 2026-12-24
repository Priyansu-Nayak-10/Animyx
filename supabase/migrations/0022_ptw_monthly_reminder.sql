-- 0022_ptw_monthly_reminder.sql
-- Additive columns on profiles for optional Plan to Watch monthly reminder.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS notify_ptw_monthly BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS last_ptw_reminder_at TIMESTAMPTZ NULL;
