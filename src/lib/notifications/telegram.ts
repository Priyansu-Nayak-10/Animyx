import { createAdminClient } from '@/lib/supabase/admin';

export type AlertType = 'new_release' | 'next_season' | 'finished_airing';

export function escapeTelegramHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getEmoji(type: AlertType | 'test'): string {
  if (type === 'new_release') return '🚀';
  if (type === 'next_season') return '🎬';
  if (type === 'finished_airing') return '🏁';
  return '✨';
}

export function getAppBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');
  return raw.replace(/\/$/, '');
}

export async function sendTelegramAlert(input: {
  userId: string;
  chatId: string;
  type: AlertType | 'test';
  anilistId?: number;
  title: string;
  message: string;
}): Promise<{ ok: boolean; unlinked?: boolean; error?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return { ok: false, error: 'Missing TELEGRAM_BOT_TOKEN' };

  const emoji = getEmoji(input.type);
  const safeTitle = escapeTelegramHtml(input.title);
  const safeMsg = escapeTelegramHtml(input.message);
  const baseUrl = getAppBaseUrl();
  const link = input.anilistId ? `\n<a href="${escapeTelegramHtml(`${baseUrl}/anime/${input.anilistId}`)}">View on Animyx</a>` : '';

  const text = `${emoji} <b>${safeTitle}</b>\n${safeMsg}${link}`;

  const postMessage = async () =>
    fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: input.chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    });

  let res = await postMessage();

  // Honor Telegram 429 retry_after once
  if (res.status === 429) {
    const body = (await res.json().catch(() => ({}))) as { parameters?: { retry_after?: number } };
    const waitSec = Math.min(10, Math.max(1, body.parameters?.retry_after ?? 2));
    await new Promise((r) => setTimeout(r, waitSec * 1000));
    res = await postMessage();
  }

  if (res.ok) {
    // Small delay to stay comfortably under Telegram free rate limits
    await new Promise((r) => setTimeout(r, 60));
    return { ok: true };
  }

  const errBody = (await res.json().catch(() => ({}))) as { description?: string };
  const desc = (errBody.description || '').toLowerCase();

  // Unlink dead/blocked chats on 403 or chat not found
  if (res.status === 403 || desc.includes('blocked') || desc.includes('chat not found')) {
    const admin = createAdminClient();
    await admin
      .from('telegram_links')
      .update({ chat_id: null, linked_at: null, send_enabled: false })
      .eq('user_id', input.userId);
    return { ok: false, unlinked: true, error: errBody.description || 'Chat unlinked' };
  }

  return { ok: false, error: errBody.description || `Telegram HTTP ${res.status}` };
}
