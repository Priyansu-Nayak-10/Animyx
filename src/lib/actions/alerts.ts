'use server';

import crypto from 'node:crypto';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getUserBotEnv, isAdminUser } from '@/lib/auth/roles';
import { getTelegramBotConfig, sendTelegramAlert } from '@/lib/notifications/telegram';

export async function createTelegramLinkAction() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const botEnv = getUserBotEnv(user);
  const { username: botUsername } = getTelegramBotConfig(botEnv);
  if (!botUsername) {
    return { error: `Telegram bot username (${botEnv}) is not configured` };
  }

  const token = crypto.randomBytes(16).toString('hex');
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const admin = createAdminClient();

  if (isAdminUser(user)) {
    const { data: prof, error: profErr } = await admin
      .from('profiles')
      .select('admin_defaults_applied')
      .eq('id', user.id)
      .maybeSingle();

    if (!profErr && !prof?.admin_defaults_applied) {
      await admin
        .from('profiles')
        .upsert(
          {
            id: user.id,
            notify_new_episode: false,
            notify_final_episode: false,
            notify_sequel: false,
            notify_dub: false,
            notify_ptw_monthly: false,
            admin_defaults_applied: true,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' },
        );
    }
  }

  const { error } = await admin.from('telegram_links').upsert(
    {
      user_id: user.id,
      chat_id: null,
      linked_at: null,
      bot_env: botEnv,
      link_token: token,
      link_token_expires_at: expiresAt,
      send_enabled: true,
    },
    { onConflict: 'user_id' },
  );

  if (error) return { error: error.message };

  return {
    deepLink: `https://t.me/${botUsername}?start=${token}`,
    expiresAt,
  };
}

export async function disconnectTelegramAction() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const admin = createAdminClient();
  const { error } = await admin
    .from('telegram_links')
    .update({
      chat_id: null,
      link_token: null,
      link_token_expires_at: null,
      linked_at: null,
      send_enabled: true,
    })
    .eq('user_id', user.id);

  if (error) return { error: error.message };
  return { ok: true };
}

export async function sendTelegramTestAction() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };
  if (!isAdminUser(user)) return { error: 'Only admins can send test alerts' };

  const admin = createAdminClient();
  const { data: link } = await admin
    .from('telegram_links')
    .select('chat_id, bot_env')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!link?.chat_id) return { error: 'Telegram is not linked' };
  if (link.bot_env !== 'dev') {
    return { error: 'Reconnect Telegram so your admin account uses the Developer bot' };
  }

  const res = await sendTelegramAlert({
    userId: user.id,
    chatId: link.chat_id,
    botEnv: 'dev',
    htmlMessage: '<b>Animyx Dev Test Alert</b>\nYour Developer bot notifications are connected and working!',
  });

  if (!res.ok) return { error: res.error || 'Failed to send test message' };
  return { ok: true };
}
