-- 0006_security_hardening.sql
-- Privilege & storage RLS hardening (idempotent, safe to run if 0005 was already applied)

-- Only the server (service_role) may write to telegram_links (chat_id, link_token)
REVOKE INSERT, UPDATE, DELETE ON public.telegram_links FROM anon, authenticated;

-- anime_watch_state is managed exclusively by the server cron job
REVOKE ALL ON public.anime_watch_state FROM anon, authenticated;

-- Replace any broad "Public read avatars" policy with owner-only read policy
DROP POLICY IF EXISTS "Public read avatars" ON storage.objects;
DROP POLICY IF EXISTS "Users can read own avatar" ON storage.objects;
CREATE POLICY "Users can read own avatar"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
