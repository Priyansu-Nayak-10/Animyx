-- 0025_admin_alert_defaults.sql
-- Track whether one-time admin alert defaults (all user-facing alerts OFF) have been applied,
-- so subsequent manual choices survive Telegram reconnects and deploys.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS admin_defaults_applied BOOLEAN NOT NULL DEFAULT false;
