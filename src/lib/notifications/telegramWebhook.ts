import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeEqual } from '@/lib/security';
import { isAdminUserId, type BotEnv } from '@/lib/auth/roles';
import {
  answerCallbackQuery,
  editTelegramMessage,
  escapeTelegramHtml,
  getTelegramBotConfig,
  splitTelegramHtmlMessage,
  TELEGRAM_MESSAGE_LIMIT,
  type InlineKeyboardButton,
} from '@/lib/notifications/telegram';
import { seedAnimeWatchState } from '@/lib/notifications/watchState';
import { fetchAnimeSnapshot } from '@/lib/actions/snapshot';
import { buildTodayEpisodesHtml } from '@/lib/notifications/todaySchedule';
import { checkTelegramWebhookRateLimit } from '@/lib/notifications/rateLimit';
import {
  buildAlertsPrefsReply,
  buildCalendarReply,
  buildDigestPrefsReply,
  buildDubWatchReply,
  buildLibraryListReply,
  buildNextEpisodesReply,
  buildQuietPrefsReply,
  buildSearchReply,
  buildUpdatesReply,
  buildUserStatusReply,
  QUIET_HOUR_PRESETS,
  QUIET_TIMEZONE_PRESETS,
} from '@/lib/notifications/userCommands';
import {
  buildAnimeCheckHtml,
  buildDevCronStatusHtml,
  buildDevJobsHtml,
  buildDevLiveStatusLine,
  buildDevLogsHtml,
  buildDevStatsHtml,
  buildDevTestAlertHtml,
  DEV_ONLY_COMMANDS,
  resolveAuthorizedDevChat,
} from '@/lib/notifications/devCommands';
import {
  buildConnectButtonKeyboard,
  buildDevConnectedHtml,
  buildUserConnectedHtml,
  buildUserHelpHtml,
  buildUserWelcomeBackHtml,
  DEV_CONNECT_REQUIRED_HTML,
  DEV_CONSOLE_KEYBOARD,
  DEV_HELP_HTML,
  USER_CONNECT_REQUIRED_HTML,
  USER_LINK_FAILED_HTML,
  USER_RANDOM_TEXT_HTML,
  USER_WELCOME_BACK_KEYBOARD,
  USER_WELCOME_HTML,
} from '@/lib/notifications/botMessages';
import { logNotificationError } from '@/lib/notifications/errorLog';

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

async function replyTelegram(
  botEnv: BotEnv,
  chatId: string,
  text: string,
  parseMode?: 'HTML',
  inlineKeyboard?: InlineKeyboardButton[][],
) {
  const { token } = getTelegramBotConfig(botEnv);
  if (!token) return;
  const chunks =
    parseMode === 'HTML'
      ? splitTelegramHtmlMessage(text, TELEGRAM_MESSAGE_LIMIT)
      : text.length <= TELEGRAM_MESSAGE_LIMIT
        ? [text]
        : [text.slice(0, TELEGRAM_MESSAGE_LIMIT)];
  for (let i = 0; i < chunks.length; i += 1) {
    const isLast = i === chunks.length - 1;
    const bodyObj: Record<string, unknown> = {
      chat_id: chatId,
      text: chunks[i],
      ...(parseMode ? { parse_mode: parseMode, disable_web_page_preview: true } : {}),
      ...(isLast && inlineKeyboard?.length ? { reply_markup: { inline_keyboard: inlineKeyboard } } : {}),
    };
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyObj),
    }).catch(() => null);

    if (res && !res.ok && res.status === 400 && bodyObj.reply_markup) {
      delete bodyObj.reply_markup;
      await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyObj),
      }).catch(() => null);
    }
  }
}

async function resolveUserDisplayName(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
): Promise<string> {
  const { data: profile } = await admin
    .from('profiles')
    .select('username')
    .eq('id', userId)
    .maybeSingle();
  return (profile?.username as string | null)?.trim() || 'there';
}

async function getLinkedUserId(
  admin: ReturnType<typeof createAdminClient>,
  botEnv: BotEnv,
  chatId: string,
): Promise<string | null> {
  const { data: link } = await admin
    .from('telegram_links')
    .select('user_id')
    .eq('bot_env', botEnv)
    .eq('chat_id', chatId)
    .maybeSingle();
  return (link?.user_id as string | undefined) ?? null;
}

async function handleCallbackQuery(
  cq: NonNullable<TelegramUpdate['callback_query']>,
  botEnv: BotEnv,
) {
  const chatId = cq.message?.chat?.id ? String(cq.message.chat.id) : '';
  const messageId = cq.message?.message_id;
  const data = cq.data?.trim() ?? '';
  const isPhoto = Boolean(cq.message?.photo && cq.message.photo.length > 0);
  const baseText = cq.message?.caption ?? cq.message?.text ?? '';

  if (!chatId || !messageId || !data) {
    await answerCallbackQuery(cq.id, 'Invalid action.', botEnv);
    return;
  }

  const admin = createAdminClient();
  if (botEnv === 'dev') {
    const auth = await resolveAuthorizedDevChat(admin, chatId);
    if (!auth.authorized) {
      void logNotificationError({
        admin,
        source: 'dev_webhook',
        job: 'auth',
        message: 'Unauthorized dev bot callback attempt',
        context: { botEnv: 'dev' },
      });
      return; // Silent ignore
    }

    if (data === 'dev:status' || data === 'dev:jobs' || data === 'dev:logs') {
      await answerCallbackQuery(cq.id, undefined, 'dev');
      const html =
        data === 'dev:status'
          ? await buildDevCronStatusHtml(auth.adminUserId)
          : data === 'dev:jobs'
            ? await buildDevJobsHtml(admin)
            : await buildDevLogsHtml(admin);
      await replyTelegram('dev', chatId, html, 'HTML');
      return;
    }
  }

  const rl = await checkTelegramWebhookRateLimit(admin, botEnv, chatId);
  if (!rl.allowed) {
    await answerCallbackQuery(
      cq.id,
      rl.shouldWarn ? 'Too many requests. Wait a minute.' : undefined,
      botEnv,
    );
    return;
  }

  // Public /updates pagination works without linking: pg:u:<page>
  const updatesPgMatch = /^pg:u:(\d+)$/.exec(data);
  if (updatesPgMatch) {
    const page = Number(updatesPgMatch[1]);
    const reply = await buildUpdatesReply(page);
    await answerCallbackQuery(cq.id, undefined, botEnv);
    await editTelegramMessage({
      chatId,
      messageId,
      isPhoto: false,
      htmlText: reply.html,
      inlineKeyboard: reply.inlineKeyboard,
      botEnv,
    });
    return;
  }

  const userId = await getLinkedUserId(admin, botEnv, chatId);
  if (!userId) {
    await answerCallbackQuery(
      cq.id,
      'Account not linked. Connect Telegram in Profile → Settings.',
      botEnv,
    );
    return;
  }

  // Welcome-back shortcut buttons: cmd:next | cmd:calendar | cmd:alerts
  if (data === 'cmd:next' || data === 'cmd:calendar' || data === 'cmd:alerts') {
    await answerCallbackQuery(cq.id, undefined, botEnv);
    const reply =
      data === 'cmd:next'
        ? await buildNextEpisodesReply(userId, 1)
        : data === 'cmd:calendar'
          ? await buildCalendarReply(userId)
          : await buildAlertsPrefsReply(userId);
    await replyTelegram(botEnv, chatId, reply.html, 'HTML', reply.inlineKeyboard);
    return;
  }

  // Pagination callbacks: pg:<w|c|d|n>:<page>
  const pgMatch = /^pg:([wcdn]):(\d+)$/.exec(data);
  if (pgMatch) {
    const cmd = pgMatch[1];
    const page = Number(pgMatch[2]);
    const reply =
      cmd === 'w'
        ? await buildLibraryListReply(userId, 'watching', page)
        : cmd === 'c'
          ? await buildLibraryListReply(userId, 'completed', page)
          : cmd === 'd'
            ? await buildDubWatchReply(userId, page)
            : await buildNextEpisodesReply(userId, page);
    await answerCallbackQuery(cq.id, undefined, botEnv);
    await editTelegramMessage({
      chatId,
      messageId,
      isPhoto: false,
      htmlText: reply.html,
      inlineKeyboard: reply.inlineKeyboard,
      botEnv,
    });
    return;
  }

  // Calendar day callback: cal:<YYYY-MM-DD>
  const calMatch = /^cal:(\d{4}-\d{2}-\d{2})$/.exec(data);
  if (calMatch) {
    const reply = await buildCalendarReply(userId, calMatch[1]);
    await answerCallbackQuery(cq.id, undefined, botEnv);
    await editTelegramMessage({
      chatId,
      messageId,
      isPhoto: false,
      htmlText: reply.html,
      inlineKeyboard: reply.inlineKeyboard,
      botEnv,
    });
    return;
  }

  // Alert toggle callbacks: t:<ep|fin|seq|dub|ptw>
  const toggleMatch = /^t:(ep|fin|seq|dub|ptw)$/.exec(data);
  if (toggleMatch) {
    const colMap: Record<string, string> = {
      ep: 'notify_new_episode',
      fin: 'notify_final_episode',
      seq: 'notify_sequel',
      dub: 'notify_dub',
      ptw: 'notify_ptw_monthly',
    };
    const col = colMap[toggleMatch[1]];
    const primary = await admin
      .from('profiles')
      .select('notify_new_episode, notify_final_episode, notify_sequel, notify_dub, notify_ptw_monthly')
      .eq('id', userId)
      .maybeSingle();
    let prof = primary.data as Record<string, unknown> | null;
    if (primary.error) {
      const fallback = await admin
        .from('profiles')
        .select('notify_new_episode, notify_final_episode, notify_sequel, notify_dub')
        .eq('id', userId)
        .maybeSingle();
      prof = fallback.data as Record<string, unknown> | null;
    }
    const curVal =
      col === 'notify_final_episode' && prof?.notify_final_episode == null
        ? prof?.notify_new_episode !== false
        : prof?.[col] !== false;
    await admin
      .from('profiles')
      .update({ [col]: !curVal, updated_at: new Date().toISOString() })
      .eq('id', userId);
    const reply = await buildAlertsPrefsReply(userId);
    await answerCallbackQuery(cq.id, 'Updated', botEnv);
    await editTelegramMessage({
      chatId,
      messageId,
      isPhoto: false,
      htmlText: reply.html,
      inlineKeyboard: reply.inlineKeyboard,
      botEnv,
    });
    return;
  }

  // Quiet hours presets: q:<code >
  const quietMatch = /^q:(22-7|23-7|0-8|off)$/.exec(data);
  if (quietMatch) {
    const preset = QUIET_HOUR_PRESETS.find((p) => p.code === quietMatch[1]);
    if (preset) {
      await admin
        .from('profiles')
        .update({
          quiet_start_hour: preset.start,
          quiet_end_hour: preset.end,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId);
    }
    const reply = await buildQuietPrefsReply(userId);
    await answerCallbackQuery(cq.id, preset ? `Quiet hours: ${preset.label}` : 'Updated', botEnv);
    await editTelegramMessage({
      chatId,
      messageId,
      isPhoto: false,
      htmlText: reply.html,
      inlineKeyboard: reply.inlineKeyboard,
      botEnv,
    });
    return;
  }

  // Timezone preset callback: tz:<code >
  const tzMatch = /^tz:([a-z]{3})$/.exec(data);
  if (tzMatch) {
    const preset = QUIET_TIMEZONE_PRESETS.find((p) => p.code === tzMatch[1]);
    if (preset) {
      await admin
        .from('profiles')
        .update({ timezone: preset.tz, updated_at: new Date().toISOString() })
        .eq('id', userId);
    }
    const reply = await buildQuietPrefsReply(userId);
    await answerCallbackQuery(cq.id, preset ? `Timezone: ${preset.tz}` : 'Updated', botEnv);
    await editTelegramMessage({
      chatId,
      messageId,
      isPhoto: false,
      htmlText: reply.html,
      inlineKeyboard: reply.inlineKeyboard,
      botEnv,
    });
    return;
  }

  // Digest frequency callback: d:<off|daily|weekly>
  const digestMatch = /^d:(off|daily|weekly)$/.exec(data);
  if (digestMatch) {
    await admin
      .from('profiles')
      .update({ digest_frequency: digestMatch[1], updated_at: new Date().toISOString() })
      .eq('id', userId);
    const reply = await buildDigestPrefsReply(userId);
    await answerCallbackQuery(cq.id, `Digest: ${digestMatch[1]}`, botEnv);
    await editTelegramMessage({
      chatId,
      messageId,
      isPhoto: false,
      htmlText: reply.html,
      inlineKeyboard: reply.inlineKeyboard,
      botEnv,
    });
    return;
  }

  // Existing alert card & search Plan-to-Watch callbacks: [cpmus]:<anilistId>
  const match = /^([cpmus]):(\d+)$/.exec(data);
  if (!match) {
    await answerCallbackQuery(cq.id, 'Unknown action.', botEnv);
    return;
  }

  const action = match[1];
  const anilistId = Number(match[2]);
  const now = new Date().toISOString();
  let statusLine = '';
  let toastText = 'Updated';
  const isSearchCard = baseText.startsWith('Search results for');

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
      .select('id, status')
      .eq('user_id', userId)
      .eq('anilist_id', anilistId)
      .maybeSingle();

    if (existingLib) {
      if (isSearchCard) {
        await answerCallbackQuery(
          cq.id,
          `Already in your library (${String(existingLib.status)}).`,
          botEnv,
        );
        return;
      }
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
          airing_status:
            followRow?.airing_status ?? seqRow?.airing_status ?? snap?.airing_status ?? 'Not yet aired',
          updated_at: now,
        },
        { onConflict: 'user_id,anilist_id' },
      );
    }
    statusLine = '📌 Added to Plan to Watch.';
    toastText = 'Added to Plan to Watch';
    if (isSearchCard) {
      await answerCallbackQuery(cq.id, toastText, botEnv);
      return;
    }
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
        airing_status:
          followRow?.airing_status ?? seqRow?.airing_status ?? snap?.airing_status ?? 'Airing',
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

  await answerCallbackQuery(cq.id, toastText, botEnv);

  const safeBase = escapeTelegramHtml(baseText);
  const updatedText = safeBase
    ? `${safeBase}\n\n<b>${escapeTelegramHtml(statusLine)}</b>`
    : `<b>${escapeTelegramHtml(statusLine)}</b>`;

  await editTelegramMessage({
    chatId,
    messageId,
    isPhoto,
    htmlText: updatedText,
    botEnv,
  });
}

export async function handleTelegramWebhook(req: Request, botEnv: BotEnv) {
  const { webhookSecret: expectedSecret } = getTelegramBotConfig(botEnv);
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
    await handleCallbackQuery(body.callback_query, botEnv);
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
      if (botEnv === 'dev') {
        const auth = await resolveAuthorizedDevChat(admin, chatId);
        if (!auth.authorized) {
          void logNotificationError({
            admin,
            source: 'dev_webhook',
            job: 'auth',
            message: 'Unauthorized dev bot /start attempt',
            context: { botEnv: 'dev' },
          });
          return NextResponse.json({ ok: true });
        }
        if (!auth.adminUserId) {
          await replyTelegram('dev', chatId, DEV_CONNECT_REQUIRED_HTML, 'HTML', buildConnectButtonKeyboard());
          return NextResponse.json({ ok: true });
        }
        const [name, statusLine] = await Promise.all([
          resolveUserDisplayName(admin, auth.adminUserId),
          buildDevLiveStatusLine(admin),
        ]);
        await replyTelegram('dev', chatId, buildDevConnectedHtml(name, statusLine), 'HTML', DEV_CONSOLE_KEYBOARD);
        return NextResponse.json({ ok: true });
      }

      const existingUserId = await getLinkedUserId(admin, 'prod', chatId);
      if (existingUserId) {
        const name = await resolveUserDisplayName(admin, existingUserId);
        await replyTelegram(
          'prod',
          chatId,
          buildUserWelcomeBackHtml(name),
          'HTML',
          USER_WELCOME_BACK_KEYBOARD,
        );
      } else {
        await replyTelegram('prod', chatId, USER_WELCOME_HTML, 'HTML', buildConnectButtonKeyboard());
      }
      return NextResponse.json({ ok: true });
    }

    const { data: linkRow } = await admin
      .from('telegram_links')
      .select('user_id, bot_env, link_token_expires_at')
      .eq('link_token', token)
      .maybeSingle();

    if (botEnv === 'dev' && (!linkRow || !isAdminUserId(linkRow.user_id as string))) {
      void logNotificationError({
        admin,
        source: 'dev_webhook',
        job: 'auth',
        message: 'Unauthorized dev bot /start token attempt',
        context: { botEnv: 'dev' },
      });
      return NextResponse.json({ ok: true }); // Silent ignore for non-admin on dev bot
    }

    if (
      !linkRow ||
      !linkRow.link_token_expires_at ||
      new Date(linkRow.link_token_expires_at).getTime() < Date.now()
    ) {
      await replyTelegram(
        botEnv,
        chatId,
        USER_LINK_FAILED_HTML,
        'HTML',
        botEnv === 'prod' ? buildConnectButtonKeyboard() : undefined,
      );
      return NextResponse.json({ ok: true });
    }

    if (linkRow.bot_env !== botEnv) {
      await replyTelegram(
        botEnv,
        chatId,
        USER_LINK_FAILED_HTML,
        'HTML',
        botEnv === 'prod' ? buildConnectButtonKeyboard() : undefined,
      );
      return NextResponse.json({ ok: true });
    }

    const { data: existingChatOwner } = await admin
      .from('telegram_links')
      .select('user_id')
      .eq('bot_env', botEnv)
      .eq('chat_id', chatId)
      .neq('user_id', linkRow.user_id)
      .maybeSingle();

    if (existingChatOwner) {
      await replyTelegram(
        botEnv,
        chatId,
        'This Telegram chat is already linked to another Animyx account on this bot. Disconnect it there first, then try again.',
      );
      return NextResponse.json({ ok: true });
    }

    const { data: updatedLink, error: updateErr } = await admin
      .from('telegram_links')
      .update({
        chat_id: chatId,
        bot_env: botEnv,
        linked_at: new Date().toISOString(),
        link_token: null,
        link_token_expires_at: null,
        send_enabled: true,
      })
      .eq('user_id', linkRow.user_id)
      .eq('link_token', token)
      .select('user_id')
      .maybeSingle();

    if (updateErr || !updatedLink) {
      if (updateErr?.code === '23505') {
        await replyTelegram(
          botEnv,
          chatId,
          'This Telegram chat is already linked to another Animyx account on this bot. Disconnect it there first, then try again.',
        );
      } else {
        await replyTelegram(
          botEnv,
          chatId,
          USER_LINK_FAILED_HTML,
          'HTML',
          botEnv === 'prod' ? buildConnectButtonKeyboard() : undefined,
        );
      }
      return NextResponse.json({ ok: true });
    }

    if (botEnv === 'dev') {
      const [name, statusLine] = await Promise.all([
        resolveUserDisplayName(admin, linkRow.user_id as string),
        buildDevLiveStatusLine(admin),
      ]);
      await replyTelegram('dev', chatId, buildDevConnectedHtml(name, statusLine), 'HTML', DEV_CONSOLE_KEYBOARD);
      return NextResponse.json({ ok: true });
    }

    const name = await resolveUserDisplayName(admin, linkRow.user_id as string);
    await replyTelegram('prod', chatId, buildUserConnectedHtml(name), 'HTML');
    return NextResponse.json({ ok: true });
  }

  const firstSpace = text.search(/\s/);
  const rawCmd = firstSpace === -1 ? text : text.slice(0, firstSpace);
  const cmdArgs = firstSpace === -1 ? '' : text.slice(firstSpace + 1).trim();
  const command = rawCmd.split('@')[0].toLowerCase();

  // Dev bot: strictly admin-only; ignore everyone else silently
  if (botEnv === 'dev') {
    const auth = await resolveAuthorizedDevChat(admin, chatId);
    if (!auth.authorized) {
      void logNotificationError({
        admin,
        source: 'dev_webhook',
        job: 'auth',
        message: 'Unauthorized dev bot message attempt',
        context: { botEnv: 'dev' },
      });
      return NextResponse.json({ ok: true });
    }

    const rl = await checkTelegramWebhookRateLimit(admin, 'dev', chatId);
    if (!rl.allowed) {
      if (rl.shouldWarn) {
        await replyTelegram('dev', chatId, "You're sending commands too fast. Please wait a minute.");
      }
      return NextResponse.json({ ok: true });
    }

    if (command === '/status') {
      const html = await buildDevCronStatusHtml(auth.adminUserId);
      await replyTelegram('dev', chatId, html, 'HTML');
    } else if (command === '/jobs') {
      const html = await buildDevJobsHtml(admin);
      await replyTelegram('dev', chatId, html, 'HTML');
    } else if (command === '/logs') {
      const html = await buildDevLogsHtml(admin);
      await replyTelegram('dev', chatId, html, 'HTML');
    } else if (command === '/stats') {
      const html = await buildDevStatsHtml(admin);
      await replyTelegram('dev', chatId, html, 'HTML');
    } else if (command === '/animecheck') {
      const html = await buildAnimeCheckHtml(admin, cmdArgs);
      await replyTelegram('dev', chatId, html, 'HTML');
    } else if (command === '/testepisode') {
      await replyTelegram('dev', chatId, buildDevTestAlertHtml('episode'), 'HTML');
    } else if (command === '/testfinal') {
      await replyTelegram('dev', chatId, buildDevTestAlertHtml('final'), 'HTML');
    } else if (command === '/testsequel') {
      await replyTelegram('dev', chatId, buildDevTestAlertHtml('sequel'), 'HTML');
    } else if (command === '/testdub') {
      await replyTelegram('dev', chatId, buildDevTestAlertHtml('dub'), 'HTML');
    } else if (command === '/today' && auth.adminUserId) {
      const html = await buildTodayEpisodesHtml(auth.adminUserId);
      await replyTelegram('dev', chatId, html, 'HTML');
    } else if (command === '/help') {
      await replyTelegram('dev', chatId, DEV_HELP_HTML, 'HTML');
    }
    return NextResponse.json({ ok: true });
  }

  // User bot (prod): silently ignore dev-only commands
  if (DEV_ONLY_COMMANDS.has(command)) {
    return NextResponse.json({ ok: true });
  }

  const rl = await checkTelegramWebhookRateLimit(admin, 'prod', chatId);
  if (!rl.allowed) {
    if (rl.shouldWarn) {
      await replyTelegram(
        'prod',
        chatId,
        "You're sending commands too fast. Please wait a minute and try again.",
      );
    }
    return NextResponse.json({ ok: true });
  }

  const userId = await getLinkedUserId(admin, 'prod', chatId);

  if (command === '/stop') {
    await admin
      .from('telegram_links')
      .update({ send_enabled: false })
      .eq('bot_env', 'prod')
      .eq('chat_id', chatId);
    await replyTelegram(
      'prod',
      chatId,
      'Telegram notifications paused. You can re-enable them in Animyx Profile → Settings.',
    );
    return NextResponse.json({ ok: true });
  }

  if (command === '/help') {
    await replyTelegram(
      'prod',
      chatId,
      buildUserHelpHtml(Boolean(userId)),
      'HTML',
      userId ? undefined : buildConnectButtonKeyboard(),
    );
    return NextResponse.json({ ok: true });
  }

  if (command === '/updates') {
    const res = await buildUpdatesReply(1);
    await replyTelegram('prod', chatId, res.html, 'HTML', res.inlineKeyboard);
    return NextResponse.json({ ok: true });
  }

  if (command === '/search') {
    const res = await buildSearchReply(cmdArgs);
    await replyTelegram('prod', chatId, res.html, 'HTML', res.inlineKeyboard);
    return NextResponse.json({ ok: true });
  }

  const PERSONAL_COMMANDS = new Set([
    '/status',
    '/watching',
    '/completed',
    '/dubwatch',
    '/next',
    '/calendar',
    '/alerts',
    '/quiet',
    '/digest',
    '/today',
  ]);

  if (!PERSONAL_COMMANDS.has(command)) {
    await replyTelegram('prod', chatId, USER_RANDOM_TEXT_HTML, 'HTML');
    return NextResponse.json({ ok: true });
  }

  if (!userId) {
    await replyTelegram(
      'prod',
      chatId,
      USER_CONNECT_REQUIRED_HTML,
      'HTML',
      buildConnectButtonKeyboard(),
    );
    return NextResponse.json({ ok: true });
  }

  if (command === '/status') {
    const res = await buildUserStatusReply(userId);
    await replyTelegram('prod', chatId, res.html, 'HTML', res.inlineKeyboard);
  } else if (command === '/watching') {
    const res = await buildLibraryListReply(userId, 'watching', 1);
    await replyTelegram('prod', chatId, res.html, 'HTML', res.inlineKeyboard);
  } else if (command === '/completed') {
    const res = await buildLibraryListReply(userId, 'completed', 1);
    await replyTelegram('prod', chatId, res.html, 'HTML', res.inlineKeyboard);
  } else if (command === '/dubwatch') {
    const res = await buildDubWatchReply(userId, 1);
    await replyTelegram('prod', chatId, res.html, 'HTML', res.inlineKeyboard);
  } else if (command === '/next') {
    const res = await buildNextEpisodesReply(userId, 1);
    await replyTelegram('prod', chatId, res.html, 'HTML', res.inlineKeyboard);
  } else if (command === '/calendar') {
    const res = await buildCalendarReply(userId);
    await replyTelegram('prod', chatId, res.html, 'HTML', res.inlineKeyboard);
  } else if (command === '/alerts') {
    const res = await buildAlertsPrefsReply(userId);
    await replyTelegram('prod', chatId, res.html, 'HTML', res.inlineKeyboard);
  } else if (command === '/quiet') {
    const res = await buildQuietPrefsReply(userId);
    await replyTelegram('prod', chatId, res.html, 'HTML', res.inlineKeyboard);
  } else if (command === '/digest') {
    const res = await buildDigestPrefsReply(userId);
    await replyTelegram('prod', chatId, res.html, 'HTML', res.inlineKeyboard);
  } else if (command === '/today') {
    const html = await buildTodayEpisodesHtml(userId);
    await replyTelegram('prod', chatId, html, 'HTML');
  }

  return NextResponse.json({ ok: true });
}
