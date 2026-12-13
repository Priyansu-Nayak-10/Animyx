import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeEqual } from '@/lib/security';
import {
  answerCallbackQuery,
  editTelegramMessage,
  escapeTelegramHtml,
} from '@/lib/notifications/telegram';
import { seedAnimeWatchState } from '@/lib/notifications/watchState';
import { fetchAnimeSnapshot } from '@/lib/actions/snapshot';

interface TelegramUpdate {
  message?: {
    text?: string;
    chat?: { id?: number | string };
  };
  callback_query?: {
    id: string;
    data?: string;
    message?: {
      message_id: number;
      chat?: { id?: number | string };
      text?: string;
      caption?: string;
      photo?: unknown[];
    };
  };
}

async function replyTelegram(chatId: string, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return;
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  }).catch(() => null);
}

async function handleCallbackQuery(
  cq: NonNullable<TelegramUpdate['callback_query']>,
) {
  const chatId = cq.message?.chat?.id ? String(cq.message.chat.id) : '';
  const messageId = cq.message?.message_id;
  const data = cq.data?.trim() ?? '';
  const isPhoto = Boolean(cq.message?.photo && cq.message.photo.length > 0);
  const baseText = cq.message?.caption ?? cq.message?.text ?? '';

  if (!chatId || !messageId || !data) {
    await answerCallbackQuery(cq.id, 'Invalid action.');
    return;
  }

  const match = /^([cpmus]):(\d+)$/.exec(data);
  if (!match) {
    await answerCallbackQuery(cq.id, 'Unknown action.');
    return;
  }

  const action = match[1];
  const anilistId = Number(match[2]);

  const admin = createAdminClient();
  const { data: link } = await admin
    .from('telegram_links')
    .select('user_id')
    .eq('chat_id', chatId)
    .maybeSingle();

  if (!link?.user_id) {
    await answerCallbackQuery(cq.id, 'Account not linked. Connect Telegram in Profile → Settings.');
    return;
  }

  const userId = link.user_id as string;
  const now = new Date().toISOString();
  let statusLine = '';
  let toastText = 'Updated';

  if (action === 'c') {
    await admin
      .from('library_entries')
      .update({ status: 'completed', completed_at: now, updated_at: now })
      .eq('user_id', userId)
      .eq('anilist_id', anilistId);
    statusLine = '✅ Marked as Completed.';
    toastText = 'Marked as Completed';
  } else if (action === 'p') {
    const { data: existingLib } = await admin
      .from('library_entries')
      .select('id')
      .eq('user_id', userId)
      .eq('anilist_id', anilistId)
      .maybeSingle();

    if (existingLib) {
      await admin
        .from('library_entries')
        .update({ status: 'plan_to_watch', updated_at: now })
        .eq('user_id', userId)
        .eq('anilist_id', anilistId);
    } else {
      const [{ data: seqRow }, { data: followRow }] = await Promise.all([
        admin
          .from('user_sequel_watches')
          .select('mal_id, title, image_url, airing_status')
          .eq('user_id', userId)
          .eq('sequel_anilist_id', anilistId)
          .maybeSingle(),
        admin
          .from('release_follows')
          .select('mal_id, title, image_url, format, episodes_total, genres, airing_status')
          .eq('user_id', userId)
          .eq('anilist_id', anilistId)
          .maybeSingle(),
      ]);
      const snap = !seqRow?.title && !followRow?.title ? await fetchAnimeSnapshot(anilistId) : null;

      await admin.from('library_entries').upsert(
        {
          user_id: userId,
          anilist_id: anilistId,
          mal_id: followRow?.mal_id ?? seqRow?.mal_id ?? snap?.mal_id ?? null,
          status: 'plan_to_watch',
          notify_episodes: true,
          title: followRow?.title ?? seqRow?.title ?? snap?.title ?? null,
          image_url: followRow?.image_url ?? seqRow?.image_url ?? snap?.image_url ?? null,
          format: followRow?.format ?? snap?.format ?? null,
          episodes_total: followRow?.episodes_total ?? snap?.episodes_total ?? null,
          genres: followRow?.genres ?? snap?.genres ?? [],
          airing_status: followRow?.airing_status ?? seqRow?.airing_status ?? snap?.airing_status ?? 'Not yet aired',
          updated_at: now,
        },
        { onConflict: 'user_id,anilist_id' },
      );
    }
    statusLine = '📌 Added to Plan to Watch.';
    toastText = 'Added to Plan to Watch';
  } else if (action === 'm') {
    await admin
      .from('library_entries')
      .update({ notify_episodes: false, updated_at: now })
      .eq('user_id', userId)
      .eq('anilist_id', anilistId);
    statusLine = '🔕 Episode alerts muted.';
    toastText = 'Episode alerts muted';
  } else if (action === 'u') {
    await admin
      .from('release_follows')
      .delete()
      .eq('user_id', userId)
      .eq('anilist_id', anilistId);
    statusLine = '🔕 Unfollowed release alerts.';
    toastText = 'Unfollowed';
  } else if (action === 's') {
    const [{ data: followRow }, { data: seqRow }] = await Promise.all([
      admin
        .from('release_follows')
        .select('mal_id, title, image_url, format, episodes_total, genres, airing_status')
        .eq('user_id', userId)
        .eq('anilist_id', anilistId)
        .maybeSingle(),
      admin
        .from('user_sequel_watches')
        .select('mal_id, title, image_url, airing_status')
        .eq('user_id', userId)
        .eq('sequel_anilist_id', anilistId)
        .maybeSingle(),
    ]);
    const snap = !followRow?.title && !seqRow?.title ? await fetchAnimeSnapshot(anilistId) : null;

    await admin.from('library_entries').upsert(
      {
        user_id: userId,
        anilist_id: anilistId,
        mal_id: followRow?.mal_id ?? seqRow?.mal_id ?? snap?.mal_id ?? null,
        status: 'watching',
        notify_episodes: true,
        started_at: now,
        title: followRow?.title ?? seqRow?.title ?? snap?.title ?? null,
        image_url: followRow?.image_url ?? seqRow?.image_url ?? snap?.image_url ?? null,
        format: followRow?.format ?? snap?.format ?? null,
        episodes_total: followRow?.episodes_total ?? snap?.episodes_total ?? null,
        genres: followRow?.genres ?? snap?.genres ?? [],
        airing_status: followRow?.airing_status ?? seqRow?.airing_status ?? snap?.airing_status ?? 'Airing',
        updated_at: now,
      },
      { onConflict: 'user_id,anilist_id' },
    );
    await admin
      .from('release_follows')
      .delete()
      .eq('user_id', userId)
      .eq('anilist_id', anilistId);

    await seedAnimeWatchState(anilistId);

    statusLine = '▶️ Added to Watching.';
    toastText = 'Added to Watching';
  }

  await answerCallbackQuery(cq.id, toastText);

  const safeBase = escapeTelegramHtml(baseText);
  const updatedText = safeBase
    ? `${safeBase}\n\n<b>${escapeTelegramHtml(statusLine)}</b>`
    : `<b>${escapeTelegramHtml(statusLine)}</b>`;

  await editTelegramMessage({
    chatId,
    messageId,
    isPhoto,
    htmlText: updatedText,
  });
}

export async function POST(req: Request) {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  const gotSecret = req.headers.get('x-telegram-bot-api-secret-token')?.trim();

  if (!expectedSecret || !safeEqual(gotSecret, expectedSecret)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  let body: TelegramUpdate;
  try {
    body = (await req.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }

  if (body.callback_query) {
    await handleCallbackQuery(body.callback_query);
    return NextResponse.json({ ok: true });
  }

  const text = body.message?.text?.trim() ?? '';
  const chatIdRaw = body.message?.chat?.id;
  if (!chatIdRaw) {
    return NextResponse.json({ ok: true });
  }
  const chatId = String(chatIdRaw);
  const admin = createAdminClient();

  if (text.startsWith('/start')) {
    const token = text.replace(/^\/start\s*/i, '').trim();
    if (!token) {
      await replyTelegram(chatId, 'Hi! Use "Connect Telegram" in Animyx Profile → Settings to link your account.');
      return NextResponse.json({ ok: true });
    }

    const { data: linkRow } = await admin
      .from('telegram_links')
      .select('user_id, link_token_expires_at')
      .eq('link_token', token)
      .maybeSingle();

    if (
      !linkRow ||
      !linkRow.link_token_expires_at ||
      new Date(linkRow.link_token_expires_at).getTime() < Date.now()
    ) {
      await replyTelegram(chatId, 'That link token is invalid or expired. Generate a fresh one in Animyx Profile → Settings.');
      return NextResponse.json({ ok: true });
    }

    await admin
      .from('telegram_links')
      .update({
        chat_id: chatId,
        linked_at: new Date().toISOString(),
        link_token: null,
        link_token_expires_at: null,
        send_enabled: true,
      })
      .eq('user_id', linkRow.user_id);

    await replyTelegram(
      chatId,
      '✅ Animyx account linked! You will now receive episode & release alerts here. Send /stop anytime to pause.',
    );
    return NextResponse.json({ ok: true });
  }

  if (text === '/stop') {
    await admin
      .from('telegram_links')
      .update({ send_enabled: false })
      .eq('chat_id', chatId);
    await replyTelegram(chatId, 'Telegram notifications paused. You can re-enable them in Animyx Profile → Settings.');
    return NextResponse.json({ ok: true });
  }

  if (text === '/help') {
    await replyTelegram(
      chatId,
      'Animyx Bot commands:\n/start <token> — Link your Animyx account\n/stop — Pause Telegram alerts\n/help — Show this message',
    );
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: true });
}
