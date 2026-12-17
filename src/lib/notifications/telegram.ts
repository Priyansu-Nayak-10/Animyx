import { createAdminClient } from '@/lib/supabase/admin';
import type { BotEnv } from '@/lib/auth/roles';

export interface TelegramBotConfig {
  token: string | undefined;
  username: string | undefined;
  webhookSecret: string | undefined;
}

export function getTelegramBotConfig(botEnv: BotEnv = 'prod'): TelegramBotConfig {
  if (botEnv === 'dev') {
    return {
      token: process.env.TELEGRAM_DEV_BOT_TOKEN?.trim(),
      username: process.env.TELEGRAM_DEV_BOT_USERNAME?.trim(),
      webhookSecret: process.env.TELEGRAM_DEV_WEBHOOK_SECRET?.trim(),
    };
  }
  return {
    token:
      process.env.TELEGRAM_PROD_BOT_TOKEN?.trim() ||
      process.env.TELEGRAM_BOT_TOKEN?.trim(),
    username:
      process.env.TELEGRAM_PROD_BOT_USERNAME?.trim() ||
      process.env.TELEGRAM_BOT_USERNAME?.trim(),
    webhookSecret:
      process.env.TELEGRAM_PROD_WEBHOOK_SECRET?.trim() ||
      process.env.TELEGRAM_WEBHOOK_SECRET?.trim(),
  };
}

export type AlertType =
  | 'new_release'
  | 'next_season'
  | 'finished_airing'
  | 'new_episode'
  | 'release_day_before'
  | 'release_day'
  | 'date_confirmed'
  | 'date_changed'
  | 'dub_started'
  | 'dub_complete';

export interface InlineKeyboardButton {
  text: string;
  callback_data?: string;
  url?: string;
}

export function escapeTelegramHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getAppBaseUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, '');
  const vercel = process.env.VERCEL_URL?.trim();
  if (vercel) return `https://${vercel.replace(/\/$/, '')}`;
  return 'http://localhost:3000';
}

async function callTelegramApi(
  token: string,
  method: string,
  payload: Record<string, unknown>,
  userIdFor403?: string,
): Promise<{ ok: boolean; status?: number; description?: string; retryAfter?: number }> {
  const postOnce = () =>
    fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

  let res = await postOnce();

  if (res.status === 429) {
    const body = (await res.json().catch(() => null)) as {
      parameters?: { retry_after?: number };
    } | null;
    const retrySec = Math.min(Number(body?.parameters?.retry_after ?? 2), 10);
    await new Promise((r) => setTimeout(r, retrySec * 1000));
    res = await postOnce();
  }

  if (res.ok) {
    return { ok: true };
  }

  const errText = await res.text().catch(() => '');
  if (
    userIdFor403 &&
    (res.status === 403 ||
      /blocked|deactivated|chat not found/i.test(errText))
  ) {
    const admin = createAdminClient();
    await admin
      .from('telegram_links')
      .update({ chat_id: null, linked_at: null, send_enabled: false })
      .eq('user_id', userIdFor403);
  }

  return { ok: false, status: res.status, description: errText };
}

export async function sendTelegramAlert(params: {
  userId: string;
  chatId: string;
  htmlMessage: string;
  inlineKeyboard?: InlineKeyboardButton[][];
  botEnv?: BotEnv;
}): Promise<{ ok: boolean; error?: string }> {
  const botEnv = params.botEnv ?? 'prod';
  const { token } = getTelegramBotConfig(botEnv);
  if (!token) return { ok: false, error: `Missing Telegram bot token (${botEnv})` };

  const payload: Record<string, unknown> = {
    chat_id: params.chatId,
    text: params.htmlMessage,
    parse_mode: 'HTML',
    disable_web_page_preview: false,
  };
  if (params.inlineKeyboard?.length) {
    payload.reply_markup = { inline_keyboard: params.inlineKeyboard };
  }

  const result = await callTelegramApi(token, 'sendMessage', payload, params.userId);
  return result.ok
    ? { ok: true }
    : { ok: false, error: `Telegram ${result.status ?? 0}: ${result.description ?? ''}` };
}

export async function sendTelegramPhoto(params: {
  userId: string;
  chatId: string;
  photoUrl?: string | null;
  caption: string;
  inlineKeyboard?: InlineKeyboardButton[][];
  botEnv?: BotEnv;
}): Promise<{ ok: boolean; error?: string }> {
  const botEnv = params.botEnv ?? 'prod';
  const { token } = getTelegramBotConfig(botEnv);
  if (!token) return { ok: false, error: `Missing Telegram bot token (${botEnv})` };

  if (!params.photoUrl) {
    return sendTelegramAlert({
      userId: params.userId,
      chatId: params.chatId,
      htmlMessage: params.caption,
      inlineKeyboard: params.inlineKeyboard,
      botEnv,
    });
  }

  const payload: Record<string, unknown> = {
    chat_id: params.chatId,
    photo: params.photoUrl,
    caption: params.caption,
    parse_mode: 'HTML',
  };
  if (params.inlineKeyboard?.length) {
    payload.reply_markup = { inline_keyboard: params.inlineKeyboard };
  }

  const result = await callTelegramApi(token, 'sendPhoto', payload, params.userId);
  const shouldFallbackToText =
    !result.ok &&
    result.status !== 401 &&
    result.status !== 403 &&
    result.status !== 429 &&
    (result.status === undefined || (result.status >= 400 && result.status < 500));

  if (shouldFallbackToText) {
    // Fallback to plain sendMessage if Telegram rejects the remote image URL
    return sendTelegramAlert({
      userId: params.userId,
      chatId: params.chatId,
      htmlMessage: params.caption,
      inlineKeyboard: params.inlineKeyboard,
      botEnv,
    });
  }

  return result.ok
    ? { ok: true }
    : { ok: false, error: `Telegram ${result.status ?? 0}: ${result.description ?? ''}` };
}

export async function answerCallbackQuery(
  callbackQueryId: string,
  text?: string,
  botEnv: BotEnv = 'prod',
): Promise<void> {
  const { token } = getTelegramBotConfig(botEnv);
  if (!token) return;
  await callTelegramApi(token, 'answerCallbackQuery', {
    callback_query_id: callbackQueryId,
    ...(text ? { text } : {}),
  });
}

export async function editTelegramMessage(params: {
  chatId: string;
  messageId: number;
  isPhoto: boolean;
  htmlText: string;
  botEnv?: BotEnv;
}): Promise<void> {
  const { token } = getTelegramBotConfig(params.botEnv ?? 'prod');
  if (!token) return;

  const method = params.isPhoto ? 'editMessageCaption' : 'editMessageText';
  const payload: Record<string, unknown> = {
    chat_id: params.chatId,
    message_id: params.messageId,
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: [] },
    ...(params.isPhoto ? { caption: params.htmlText } : { text: params.htmlText }),
  };

  await callTelegramApi(token, method, payload);
}
