import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { timingSafeCompare } from '@/lib/notifications';

interface TelegramUpdate {
  message?: {
    text?: string;
    chat?: { id?: number | string };
  };
}

async function replyTelegram(chatId: string, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return;
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  }).catch(() => {});
}

export async function POST(req: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim() || '';
  const provided = req.headers.get('x-telegram-bot-api-secret-token')?.trim() || '';

  if (!timingSafeCompare(provided, secret)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const update = (await req.json().catch(() => ({}))) as TelegramUpdate;
  const text = String(update.message?.text || '').trim();
  const chatId = update.message?.chat?.id ? String(update.message.chat.id) : '';

  if (!chatId || !text) {
    return NextResponse.json({ ok: true });
  }

  const admin = createAdminClient();

  if (text.startsWith('/start')) {
    const token = text.replace(/^\/start\s*/i, '').trim();
    if (!token) {
      await replyTelegram(chatId, 'Hi! Use "Connect Telegram" on the Animyx Alerts page to link your account.');
      return NextResponse.json({ ok: true });
    }

    const { data: row } = await admin
      .from('telegram_links')
      .select('user_id, link_token, link_token_expires_at')
      .eq('link_token', token)
      .maybeSingle();

    if (
      !row ||
      !row.link_token_expires_at ||
      new Date(row.link_token_expires_at).getTime() < Date.now()
    ) {
      await replyTelegram(chatId, 'That link token is invalid or expired. Generate a fresh one on Animyx Alerts.');
      return NextResponse.json({ ok: true });
    }

    await admin
      .from('telegram_links')
      .update({
        chat_id: chatId,
        link_token: null,
        link_token_expires_at: null,
        linked_at: new Date().toISOString(),
        send_enabled: true,
      })
      .eq('user_id', row.user_id);

    await replyTelegram(chatId, 'Linked! You will now receive Animyx release alerts here. Send /stop anytime to unlink.');
    return NextResponse.json({ ok: true });
  }

  if (text.startsWith('/stop')) {
    await admin
      .from('telegram_links')
      .update({ chat_id: null, linked_at: null, send_enabled: false })
      .eq('chat_id', chatId);
    await replyTelegram(chatId, 'Unlinked. You will no longer receive Animyx alerts here.');
    return NextResponse.json({ ok: true });
  }

  if (text.startsWith('/help')) {
    await replyTelegram(
      chatId,
      'Animyx Bot Commands:\n/start <token> - Link your Animyx account\n/stop - Unlink this chat\n/help - Show this help',
    );
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: true });
}
