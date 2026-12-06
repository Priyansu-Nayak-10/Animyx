'use server';

import crypto from 'node:crypto';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendTelegramAlert } from '@/lib/notifications/telegram';

export async function markAlertReadAction(alertId: number) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { error } = await supabase
    .from('alerts')
    .update({ read: true })
    .eq('id', alertId)
    .eq('user_id', user.id);

  if (error) return { error: error.message };
  return { ok: true };
}

export async function markAllAlertsReadAction() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { error } = await supabase
    .from('alerts')
    .update({ read: true })
    .eq('user_id', user.id)
    .eq('read', false);

  if (error) return { error: error.message };
  return { ok: true };
}

export async function deleteAlertAction(alertId: number) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { error } = await supabase
    .from('alerts')
    .delete()
    .eq('id', alertId)
    .eq('user_id', user.id);

  if (error) return { error: error.message };
  return { ok: true };
}

export async function clearReadAlertsAction() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const { error } = await supabase
    .from('alerts')
    .delete()
    .eq('user_id', user.id)
    .eq('read', true);

  if (error) return { error: error.message };
  return { ok: true };
}

export async function createTelegramLinkAction() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const botUsername = process.env.TELEGRAM_BOT_USERNAME?.trim();
  if (!botUsername) return { error: 'TELEGRAM_BOT_USERNAME is not configured' };

  const token = crypto.randomBytes(16).toString('hex');
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const admin = createAdminClient();
  const { error } = await admin.from('telegram_links').upsert(
    {
      user_id: user.id,
      link_token: token,
      link_token_expires_at: expiresAt,
    },
    { onConflict: 'user_id' },
  );

  if (error) return { error: error.message };

  return {
    deepLink: `https://t.me/${botUsername}?start=${token}`,
    expiresAt,
  };
}

export async function toggleTelegramSendAction(enabled: boolean) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const admin = createAdminClient();
  const { error } = await admin
    .from('telegram_links')
    .update({ send_enabled: enabled })
    .eq('user_id', user.id);

  if (error) return { error: error.message };
  return { ok: true };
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

  const admin = createAdminClient();
  const { data: link } = await admin
    .from('telegram_links')
    .select('chat_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!link?.chat_id) return { error: 'Telegram is not linked' };

  const res = await sendTelegramAlert({
    userId: user.id,
    chatId: link.chat_id,
    type: 'test',
    title: 'Animyx Test Alert',
    message: 'Your Telegram notifications are connected and working!',
  });

  if (!res.ok) return { error: res.error || 'Failed to send test message' };
  return { ok: true };
}

export async function simulateSampleAlertDevAction() {
  if (process.env.NODE_ENV === 'production') {
    return { error: 'Disabled in production' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not authenticated' };

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('alerts')
    .insert({
      user_id: user.id,
      type: 'new_release',
      mal_id: 52991,
      title: 'Frieren: Beyond Journey\'s End',
      image_url: 'https://cdn.myanimelist.net/images/anime/1015/138006l.jpg',
      message: 'Sample alert: Frieren is now airing!',
      dedupe_key: `dev-${Date.now()}`,
      read: false,
    })
    .select()
    .single();

  if (error) return { error: error.message };
  return { data };
}
