import { createAdminClient } from '@/lib/supabase/admin';
import type { BotEnv } from '@/lib/auth/roles';
import { logNotificationError } from '@/lib/notifications/errorLog';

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

export const TELEGRAM_CAPTION_LIMIT = 1024;
export const TELEGRAM_MESSAGE_LIMIT = 4096;
const GLOBAL_PACE_MS = 50;
const PER_CHAT_PACE_MS = 1000;
const MAX_429_RETRIES = 2;
const MAX_429_WAIT_MS = 10_000;

let lastGlobalSendAt = 0;
const lastChatSendAt = new Map<string, number>();
let paceGate: Promise<void> = Promise.resolve();

export function resetTelegramPaceForTests(): void {
  lastGlobalSendAt = 0;
  lastChatSendAt.clear();
  paceGate = Promise.resolve();
}

async function paceTelegramSend(chatId: string): Promise<void> {
  let release!: () => void;
  const prev = paceGate;
  paceGate = new Promise<void>((resolve) => {
    release = resolve;
  });

  try {
    await prev;
    const now = Date.now();
    const globalWait = Math.max(0, GLOBAL_PACE_MS - (now - lastGlobalSendAt));
    const chatWait = Math.max(0, PER_CHAT_PACE_MS - (now - (lastChatSendAt.get(chatId) ?? 0)));
    const waitMs = Math.max(globalWait, chatWait);
    if (waitMs > 0) {
      await new Promise((r) => setTimeout(r, waitMs));
    }
    const sentAt = Date.now();
    lastGlobalSendAt = sentAt;
    lastChatSendAt.set(chatId, sentAt);
  } finally {
    release();
  }
}

function closeOpenHtmlTags(html: string): string {
  const stack: string[] = [];
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9]*)(?:\s[^>]*)?>/g;
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(html)) !== null) {
    const full = match[0];
    const tag = match[1].toLowerCase();
    if (full.startsWith('</')) {
      const idx = stack.lastIndexOf(tag);
      if (idx !== -1) stack.splice(idx, 1);
    } else if (!full.endsWith('/>')) {
      stack.push(tag);
    }
  }
  let out = html;
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    out += `</${stack[i]}>`;
  }
  return out;
}

function safeCutHtmlPrefix(html: string, limit: number): string {
  if (html.length <= limit) return html;
  let cut = html.slice(0, limit);
  // Avoid cutting inside an HTML tag
  const lastOpenBracket = cut.lastIndexOf('<');
  const lastCloseBracket = cut.lastIndexOf('>');
  if (lastOpenBracket > lastCloseBracket) {
    cut = cut.slice(0, lastOpenBracket);
  }
  // Avoid cutting inside an HTML entity (&amp;, &lt;, etc.)
  const lastAmp = cut.lastIndexOf('&');
  const lastSemi = cut.lastIndexOf(';');
  if (lastAmp > lastSemi && cut.length - lastAmp <= 10) {
    cut = cut.slice(0, lastAmp);
  }
  // Cut at word boundary when reasonable
  const lastSpace = cut.lastIndexOf(' ');
  const lastNewline = cut.lastIndexOf('\n');
  const boundary = Math.max(lastSpace, lastNewline);
  if (boundary > Math.floor(limit * 0.6)) {
    cut = cut.slice(0, boundary);
  }
  return cut.trimEnd();
}

export function truncateTelegramHtml(html: string, maxLen: number = TELEGRAM_CAPTION_LIMIT): string {
  if (html.length <= maxLen) return html;
  const suffix = '…';
  // Reserve room for ellipsis and potential closing tags
  let target = Math.max(16, maxLen - suffix.length - 20);
  while (target > 16) {
    const prefix = safeCutHtmlPrefix(html, target);
    const closed = closeOpenHtmlTags(prefix) + suffix;
    if (closed.length <= maxLen) {
      return closed;
    }
    target -= 16;
  }
  return html.slice(0, maxLen);
}

export function splitTelegramHtmlMessage(
  html: string,
  maxLen: number = TELEGRAM_MESSAGE_LIMIT,
): string[] {
  if (html.length <= maxLen) return [html];

  const lines = html.split('\n');
  const chunks: string[] = [];
  let current = '';

  for (const line of lines) {
    const candidate = current ? `${current}\n${line}` : line;
    if (candidate.length <= maxLen) {
      current = candidate;
      continue;
    }

    if (current) {
      chunks.push(current);
      current = '';
    }

    if (line.length <= maxLen) {
      current = line;
    } else {
      chunks.push(truncateTelegramHtml(line, maxLen));
    }
  }

  if (current) {
    chunks.push(current);
  }
  return chunks.length > 0 ? chunks : [truncateTelegramHtml(html, maxLen)];
}

function isInlineKeyboardRejection(status: number | undefined, description: string): boolean {
  if (status !== 400) return false;
  return /inline keyboard|reply_markup|button_url_invalid|wrong http url|url.*invalid/i.test(
    description,
  );
}

async function callTelegramApi(
  token: string,
  method: string,
  payload: Record<string, unknown>,
  userIdFor403?: string,
  opts?: { pace?: boolean; botEnv?: BotEnv },
): Promise<{ ok: boolean; status?: number; description?: string; retryAfter?: number }> {
  const chatId = payload.chat_id ? String(payload.chat_id) : '';
  const shouldPace = opts?.pace !== false && Boolean(chatId) && (method === 'sendMessage' || method === 'sendPhoto');

  const postOnce = async () => {
    if (shouldPace) {
      await paceTelegramSend(chatId);
    }
    return fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  };

  let res = await postOnce();
  let totalWaitedMs = 0;

  for (let retry = 0; retry < MAX_429_RETRIES && res.status === 429; retry += 1) {
    const body = (await res.json().catch(() => null)) as {
      parameters?: { retry_after?: number };
    } | null;
    const requestedMs = Math.max(1, Number(body?.parameters?.retry_after ?? 2)) * 1000;
    const remainingBudget = MAX_429_WAIT_MS - totalWaitedMs;
    if (requestedMs > remainingBudget) {
      console.warn(`[telegram] 429 retry_after=${requestedMs}ms exceeds remaining budget=${remainingBudget}ms`);
      return {
        ok: false,
        status: 429,
        description: `Rate limited (retry_after ${Math.ceil(requestedMs / 1000)}s exceeds budget)`,
      };
    }
    totalWaitedMs += requestedMs;
    await new Promise((r) => setTimeout(r, requestedMs));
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
    try {
      await admin.from('telegram_403_events').insert({
        user_id: userIdFor403,
        bot_env: opts?.botEnv ?? 'prod',
      });
    } catch {
      // Non-fatal if migration 0013 isn't applied yet
    }
  } else if (userIdFor403) {
    void logNotificationError({
      source: 'telegram',
      job: method,
      message: `Telegram ${res.status}: ${errText}`,
      context: { botEnv: opts?.botEnv ?? 'prod', status: res.status },
    });
  }

  return { ok: false, status: res.status, description: errText };
}

export async function sendTelegramAlert(params: {
  userId: string;
  chatId: string;
  htmlMessage: string;
  inlineKeyboard?: InlineKeyboardButton[][];
  botEnv?: BotEnv;
}): Promise<{ ok: boolean; error?: string; fallbackUsed?: string }> {
  const botEnv = params.botEnv ?? 'prod';
  const { token } = getTelegramBotConfig(botEnv);
  if (!token) return { ok: false, error: `Missing Telegram bot token (${botEnv})` };

  const chunks = splitTelegramHtmlMessage(params.htmlMessage, TELEGRAM_MESSAGE_LIMIT);
  let fallbackUsed: string | undefined;

  for (let i = 0; i < chunks.length; i += 1) {
    const isLast = i === chunks.length - 1;
    const payload: Record<string, unknown> = {
      chat_id: params.chatId,
      text: chunks[i],
      parse_mode: 'HTML',
      disable_web_page_preview: false,
    };
    if (isLast && params.inlineKeyboard?.length) {
      payload.reply_markup = { inline_keyboard: params.inlineKeyboard };
    }

    let result = await callTelegramApi(token, 'sendMessage', payload, params.userId, { botEnv });
    if (!result.ok && payload.reply_markup && isInlineKeyboardRejection(result.status, result.description ?? '')) {
      console.warn('[telegram] Fallback: stripped inline_keyboard from sendMessage:', result.description);
      const withoutButtons = { ...payload };
      delete withoutButtons.reply_markup;
      fallbackUsed = 'buttonless_text';
      result = await callTelegramApi(token, 'sendMessage', withoutButtons, params.userId, { botEnv });
    }

    if (!result.ok) {
      return {
        ok: false,
        error: `Telegram ${result.status ?? 0}: ${result.description ?? ''}`,
        fallbackUsed,
      };
    }
  }

  return { ok: true, ...(fallbackUsed ? { fallbackUsed } : {}) };
}

export async function sendTelegramPhoto(params: {
  userId: string;
  chatId: string;
  photoUrl?: string | null;
  caption: string;
  inlineKeyboard?: InlineKeyboardButton[][];
  botEnv?: BotEnv;
}): Promise<{ ok: boolean; error?: string; fallbackUsed?: string }> {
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

  const safeCaption = truncateTelegramHtml(params.caption, TELEGRAM_CAPTION_LIMIT);
  const payload: Record<string, unknown> = {
    chat_id: params.chatId,
    photo: params.photoUrl,
    caption: safeCaption,
    parse_mode: 'HTML',
  };
  if (params.inlineKeyboard?.length) {
    payload.reply_markup = { inline_keyboard: params.inlineKeyboard };
  }

  let result = await callTelegramApi(token, 'sendPhoto', payload, params.userId, { botEnv });

  if (!result.ok && payload.reply_markup && isInlineKeyboardRejection(result.status, result.description ?? '')) {
    console.warn('[telegram] Fallback: stripped inline_keyboard from sendPhoto:', result.description);
    const withoutButtons = { ...payload };
    delete withoutButtons.reply_markup;
    result = await callTelegramApi(token, 'sendPhoto', withoutButtons, params.userId, { botEnv });
    if (result.ok) {
      return { ok: true, fallbackUsed: 'buttonless_photo' };
    }
  }

  const shouldFallbackToText =
    !result.ok &&
    result.status !== 401 &&
    result.status !== 403 &&
    result.status !== 429 &&
    (result.status === undefined || (result.status >= 400 && result.status < 500));

  if (shouldFallbackToText) {
    console.warn('[telegram] Fallback: sendPhoto -> sendMessage:', result.status, result.description);
    const textRes = await sendTelegramAlert({
      userId: params.userId,
      chatId: params.chatId,
      htmlMessage: params.caption,
      inlineKeyboard: params.inlineKeyboard,
      botEnv,
    });
    return {
      ...textRes,
      fallbackUsed: textRes.fallbackUsed ? `plain_text+${textRes.fallbackUsed}` : 'plain_text',
    };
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
  inlineKeyboard?: InlineKeyboardButton[][];
  botEnv?: BotEnv;
}): Promise<void> {
  const { token } = getTelegramBotConfig(params.botEnv ?? 'prod');
  if (!token) return;

  const method = params.isPhoto ? 'editMessageCaption' : 'editMessageText';
  const payload: Record<string, unknown> = {
    chat_id: params.chatId,
    message_id: params.messageId,
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: params.inlineKeyboard ?? [] },
    ...(params.isPhoto ? { caption: params.htmlText } : { text: params.htmlText }),
  };

  await callTelegramApi(token, method, payload);
}
