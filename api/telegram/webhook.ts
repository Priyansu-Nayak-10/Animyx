import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getSupabaseAdmin } from '../_lib/supabaseAdmin.js';

interface TelegramUpdate {
  message?: {
    text?: string;
    chat?: { id?: number | string; username?: string };
  };
}

function isWebhookSecretValid(req: VercelRequest): boolean {
  const configured = String(process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  const provided = String(req.headers['x-telegram-bot-api-secret-token'] || '').trim();
  if (!configured || !provided || configured.length !== provided.length) return false;
  return crypto.timingSafeEqual(Buffer.from(configured), Buffer.from(provided));
}

async function sendTelegramReply(chatId: string, text: string) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) return;
  await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  }).catch(() => {});
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!isWebhookSecretValid(req)) {
    return res.status(403).json({ error: 'Invalid webhook secret' });
  }

  const update = (req.body || {}) as TelegramUpdate;
  const text = String(update.message?.text || '').trim();
  const chatId = update.message?.chat?.id ? String(update.message.chat.id) : '';
  const username = update.message?.chat?.username || null;

  if (!chatId || !text.startsWith('/start')) {
    return res.status(200).json({ ok: true });
  }

  const token = text.replace(/^\/start\s*/i, '').trim();
  if (!token) {
    await sendTelegramReply(chatId, 'Use the "Connect Telegram" button in Animyx Settings to link your account.');
    return res.status(200).json({ ok: true });
  }

  const supabase = getSupabaseAdmin();
  const { data: tokenRow } = await supabase
    .from('telegram_link_tokens')
    .select('token, user_id, expires_at, used_at')
    .eq('token', token)
    .maybeSingle();

  if (!tokenRow || tokenRow.used_at || new Date(tokenRow.expires_at).getTime() < Date.now()) {
    await sendTelegramReply(chatId, 'This link token is invalid or expired. Please generate a new one in Animyx Settings.');
    return res.status(200).json({ ok: true });
  }

  await supabase
    .from('telegram_link_tokens')
    .update({ used_at: new Date().toISOString() })
    .eq('token', token);

  await supabase.from('user_telegram').upsert(
    {
      user_id: tokenRow.user_id,
      chat_id: chatId,
      username,
      is_active: true,
      connected_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );

  const { data: prefs } = await supabase
    .from('user_notification_prefs')
    .select('channels')
    .eq('user_id', tokenRow.user_id)
    .maybeSingle();

  const nextChannels = {
    in_app: true,
    web_push: false,
    ...(prefs?.channels as Record<string, boolean> | undefined),
    telegram: true,
  };

  await supabase.from('user_notification_prefs').upsert(
    {
      user_id: tokenRow.user_id,
      channels: nextChannels,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );

  await sendTelegramReply(chatId, 'Connected! You will now receive Animyx anime alerts here.');
  return res.status(200).json({ ok: true });
}
