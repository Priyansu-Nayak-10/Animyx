import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeEqual } from '@/lib/security';
import { getAnimeByIds } from '@/lib/anilist/client';
import type { Anime } from '@/lib/anilist/types';
import { formatStartDateLabel, formatStartDateString } from '@/lib/utils';
import {
  escapeTelegramHtml,
  getAppBaseUrl,
  sendTelegramPhoto,
  type AlertType,
  type InlineKeyboardButton,
} from '@/lib/notifications/telegram';

const MAX_PER_RUN = 40;

function isFullDate(dateStr?: string | null): boolean {
  return Boolean(dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr));
}

function addUtcDays(date: Date, days: number): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days));
  return d.toISOString().slice(0, 10);
}

interface TelegramRecipient {
  chatId: string;
  notifyNewEpisode: boolean;
  notifySequel: boolean;
}

const EPISODE_ALERT_TYPES = new Set<AlertType>(['new_episode', 'finished_airing']);
const SEQUEL_ALERT_TYPES = new Set<AlertType>([
  'new_release',
  'next_season',
  'release_day_before',
  'release_day',
  'date_confirmed',
  'date_changed',
]);

async function getActiveTelegramMap(admin: ReturnType<typeof createAdminClient>) {
  const { data } = await admin
    .from('telegram_links')
    .select('user_id, chat_id')
    .eq('send_enabled', true)
    .not('chat_id', 'is', null);

  const userIds = (data ?? []).map((r) => r.user_id as string).filter(Boolean);
  const prefsByUser = new Map<string, { notifyNewEpisode: boolean; notifySequel: boolean }>();

  if (userIds.length > 0) {
    const { data: profiles } = await admin
      .from('profiles')
      .select('id, notify_new_episode, notify_sequel')
      .in('id', userIds);

    for (const p of profiles ?? []) {
      prefsByUser.set(p.id as string, {
        notifyNewEpisode: p.notify_new_episode !== false,
        notifySequel: p.notify_sequel !== false,
      });
    }
  }

  const map = new Map<string, TelegramRecipient>();
  for (const row of data ?? []) {
    if (row.chat_id) {
      const uid = row.user_id as string;
      const prefs = prefsByUser.get(uid);
      map.set(uid, {
        chatId: row.chat_id as string,
        notifyNewEpisode: prefs?.notifyNewEpisode ?? true,
        notifySequel: prefs?.notifySequel ?? true,
      });
    }
  }
  return map;
}

async function sendDedupedTelegramCard(params: {
  admin: ReturnType<typeof createAdminClient>;
  tgMap: Map<string, TelegramRecipient>;
  userId: string;
  type: AlertType;
  anilistId: number;
  malId?: number | null;
  title: string;
  imageUrl?: string | null;
  dedupeKey: string;
  plainMessage: string;
  htmlCaption: string;
  inlineKeyboard?: InlineKeyboardButton[][];
}): Promise<boolean> {
  const recipient = params.tgMap.get(params.userId);
  if (!recipient) return false;
  if (EPISODE_ALERT_TYPES.has(params.type) && !recipient.notifyNewEpisode) return false;
  if (SEQUEL_ALERT_TYPES.has(params.type) && !recipient.notifySequel) return false;
  const chatId = recipient.chatId;

  const { error: insertErr } = await params.admin.from('alerts').insert({
    user_id: params.userId,
    type: params.type,
    anilist_id: params.anilistId,
    mal_id: params.malId ?? null,
    title: params.title,
    image_url: params.imageUrl ?? null,
    message: params.plainMessage,
    dedupe_key: params.dedupeKey,
  });

  if (insertErr) {
    // 23505 = unique violation (already sent)
    return false;
  }

  const res = await sendTelegramPhoto({
    userId: params.userId,
    chatId,
    photoUrl: params.imageUrl,
    caption: params.htmlCaption,
    inlineKeyboard: params.inlineKeyboard,
  });

  return res.ok;
}

async function sendFinishedAiringForAnime(params: {
  admin: ReturnType<typeof createAdminClient>;
  tgMap: Map<string, TelegramRecipient>;
  appUrl: string;
  anime: Anime;
}): Promise<number> {
  const { admin, tgMap, appUrl, anime } = params;
  const { data: entries } = await admin
    .from('library_entries')
    .select('user_id, status, notify_episodes')
    .eq('anilist_id', anime.id)
    .in('status', ['watching', 'plan_to_watch']);

  if (!entries || entries.length === 0) return 0;

  let sent = 0;
  const safeTitle = escapeTelegramHtml(anime.title);
  const link = `${appUrl}/anime/${anime.id}`;
  const totalLabel = anime.episodes ? `${anime.episodes} episodes` : 'All episodes';

  for (const entry of entries) {
    const userId = entry.user_id as string;
    const dedupeKey = `finished:${anime.id}:${userId}`;

    if (entry.status === 'watching' && entry.notify_episodes) {
      const ok = await sendDedupedTelegramCard({
        admin,
        tgMap,
        userId,
        type: 'finished_airing',
        anilistId: anime.id,
        malId: anime.malId,
        title: anime.title,
        imageUrl: anime.image || null,
        dedupeKey,
        plainMessage: `${anime.title} has finished airing.`,
        htmlCaption: `<b>🏁 Finished Airing</b>\n<b>${safeTitle}</b>\n${escapeTelegramHtml(totalLabel)} are now out.`,
        inlineKeyboard: [
          [
            { text: 'Mark completed', callback_data: `c:${anime.id}` },
            { text: 'Move to Plan to Watch', callback_data: `p:${anime.id}` },
          ],
          [{ text: 'View Anime', url: link }],
        ],
      });
      if (ok) sent += 1;
    } else if (entry.status === 'plan_to_watch') {
      const ok = await sendDedupedTelegramCard({
        admin,
        tgMap,
        userId,
        type: 'finished_airing',
        anilistId: anime.id,
        malId: anime.malId,
        title: anime.title,
        imageUrl: anime.image || null,
        dedupeKey,
        plainMessage: `${anime.title} has finished airing.`,
        htmlCaption: `<b>🏁 Finished Airing</b>\n<b>${safeTitle}</b>\n${escapeTelegramHtml(totalLabel)}`,
        inlineKeyboard: [[{ text: 'Open in Animyx', url: link }]],
      });
      if (ok) sent += 1;
    }
  }

  return sent;
}

async function runEpisodesJob(
  admin: ReturnType<typeof createAdminClient>,
  tgMap: Map<string, TelegramRecipient>,
) {
  const nowSec = Math.floor(Date.now() / 1000);
  const appUrl = getAppBaseUrl();
  let sent = 0;

  // 1. DB-first: only query anime whose next_airing_at has passed
  const { data: dueRows } = await admin
    .from('anime_watch_state')
    .select('anilist_id, next_airing_at, next_episode, last_notified_episode, episodes_total, last_status')
    .lte('next_airing_at', nowSec)
    .not('next_episode', 'is', null)
    .limit(MAX_PER_RUN);

  const due = (dueRows ?? []).filter(
    (r) =>
      typeof r.next_episode === 'number' &&
      (r.last_notified_episode === null || r.last_notified_episode < r.next_episode),
  );

  if (due.length > 0) {
    const dueIds = due.map((d) => d.anilist_id as number);
    const { data: watchers } = await admin
      .from('library_entries')
      .select('user_id, anilist_id, mal_id, title, image_url, episodes_total')
      .in('anilist_id', dueIds)
      .eq('status', 'watching')
      .eq('notify_episodes', true);

    const watchersByAnime = new Map<number, typeof watchers>();
    for (const w of watchers ?? []) {
      const list = watchersByAnime.get(w.anilist_id as number) ?? [];
      list.push(w);
      watchersByAnime.set(w.anilist_id as number, list);
    }

    for (const row of due) {
      const anilistId = row.anilist_id as number;
      const ep = row.next_episode as number;
      const total = row.episodes_total as number | null;
      const animeWatchers = watchersByAnime.get(anilistId) ?? [];

      for (const w of animeWatchers) {
        const title = (w.title as string) || `Anime #${anilistId}`;
        const epTotal = (w.episodes_total as number | null) ?? total;
        const epLabel = epTotal ? `Episode ${ep} / ${epTotal}` : `Episode ${ep}`;
        const safeTitle = escapeTelegramHtml(title);
        const link = `${appUrl}/anime/${anilistId}`;

        const ok = await sendDedupedTelegramCard({
          admin,
          tgMap,
          userId: w.user_id as string,
          type: 'new_episode',
          anilistId,
          malId: w.mal_id as number | null,
          title,
          imageUrl: w.image_url as string | null,
          dedupeKey: `ep-${ep}`,
          plainMessage: `${title} — ${epLabel} is out now!`,
          htmlCaption: `<b>📺 New Episode</b>\n<b>${safeTitle}</b>\n${escapeTelegramHtml(epLabel)} is out now!`,
          inlineKeyboard: [
            [
              { text: 'View Anime', url: link },
              { text: 'Mute', callback_data: `m:${anilistId}` },
            ],
          ],
        });
        if (ok) sent += 1;
      }

      await admin
        .from('anime_watch_state')
        .update({ last_notified_episode: ep, last_checked_at: new Date().toISOString() })
        .eq('anilist_id', anilistId);
    }

    // Refresh only the due anime from AniList to get the next episode or FINISHED status
    let refreshed: Anime[] = [];
    try {
      refreshed = await getAnimeByIds(dueIds);
    } catch {
      refreshed = [];
    }

    for (const anime of refreshed) {
      await admin
        .from('anime_watch_state')
        .update({
          last_status: anime.rawStatus ?? null,
          next_airing_at: anime.nextEpisode?.airingAt ?? null,
          next_episode: anime.nextEpisode?.episode ?? null,
          episodes_total: anime.episodes ?? null,
          last_checked_at: new Date().toISOString(),
        })
        .eq('anilist_id', anime.id);

      if (anime.rawStatus === 'FINISHED') {
        sent += await sendFinishedAiringForAnime({ admin, tgMap, appUrl, anime });
      }
    }
  }

  // 2. DB-first: check release_follows for 1-day-before and release-day
  const now = new Date();
  const todayStr = addUtcDays(now, 0);
  const tomorrowStr = addUtcDays(now, 1);

  const [{ data: dayBeforeRows }, { data: releaseDayRows }] = await Promise.all([
    admin
      .from('release_follows')
      .select('id, user_id, anilist_id, mal_id, title, image_url, start_date')
      .eq('start_date', tomorrowStr)
      .eq('sent_day_before', false),
    admin
      .from('release_follows')
      .select('id, user_id, anilist_id, mal_id, title, image_url, start_date')
      .eq('start_date', todayStr)
      .eq('sent_release_day', false),
  ]);

  for (const row of dayBeforeRows ?? []) {
    const anilistId = row.anilist_id as number;
    const title = (row.title as string) || `Anime #${anilistId}`;
    const link = `${appUrl}/anime/${anilistId}`;
    const ok = await sendDedupedTelegramCard({
      admin,
      tgMap,
      userId: row.user_id as string,
      type: 'release_day_before',
      anilistId,
      malId: row.mal_id as number | null,
      title,
      imageUrl: row.image_url as string | null,
      dedupeKey: `day-before-${tomorrowStr}`,
      plainMessage: `${title} premieres tomorrow (${tomorrowStr}).`,
      htmlCaption: `<b>⏳ Premieres Tomorrow</b>\n<b>${escapeTelegramHtml(title)}</b>\nStarts airing ${escapeTelegramHtml(formatStartDateLabel(tomorrowStr))}.`,
      inlineKeyboard: [
        [
          { text: 'View Anime', url: link },
          { text: 'Unfollow', callback_data: `u:${anilistId}` },
        ],
      ],
    });
    if (ok) sent += 1;
    await admin.from('release_follows').update({ sent_day_before: true }).eq('id', row.id);
  }

  for (const row of releaseDayRows ?? []) {
    const anilistId = row.anilist_id as number;
    const title = (row.title as string) || `Anime #${anilistId}`;
    const link = `${appUrl}/anime/${anilistId}`;
    const ok = await sendDedupedTelegramCard({
      admin,
      tgMap,
      userId: row.user_id as string,
      type: 'release_day',
      anilistId,
      malId: row.mal_id as number | null,
      title,
      imageUrl: row.image_url as string | null,
      dedupeKey: `release-day-${todayStr}`,
      plainMessage: `${title} premieres today!`,
      htmlCaption: `<b>🎉 Premiering Today</b>\n<b>${escapeTelegramHtml(title)}</b>\nStarts airing today!`,
      inlineKeyboard: [
        [
          { text: 'Start watching', callback_data: `s:${anilistId}` },
          { text: 'Unfollow', callback_data: `u:${anilistId}` },
        ],
        [{ text: 'View Anime', url: link }],
      ],
    });
    if (ok) sent += 1;
    await admin.from('release_follows').update({ sent_release_day: true }).eq('id', row.id);
  }

  return { dueChecked: due.length, sent };
}

async function runDailyJob(
  admin: ReturnType<typeof createAdminClient>,
  tgMap: Map<string, TelegramRecipient>,
) {
  const appUrl = getAppBaseUrl();
  let sent = 0;

  const [{ data: watchingRows }, { data: planAiringRows }, { data: followRows }] = await Promise.all([
    admin
      .from('library_entries')
      .select('anilist_id')
      .eq('status', 'watching')
      .eq('notify_episodes', true),
    admin
      .from('library_entries')
      .select('anilist_id')
      .eq('status', 'plan_to_watch')
      .in('airing_status', ['Airing', 'RELEASING']),
    admin
      .from('release_follows')
      .select('id, user_id, anilist_id, mal_id, title, image_url, start_date'),
  ]);

  const trackedLibraryIds = new Set<number>([
    ...(watchingRows ?? []).map((r) => r.anilist_id as number),
    ...(planAiringRows ?? []).map((r) => r.anilist_id as number),
  ]);

  const followsByAnime = new Map<number, NonNullable<typeof followRows>>();
  for (const f of followRows ?? []) {
    const list = followsByAnime.get(f.anilist_id as number) ?? [];
    list.push(f);
    followsByAnime.set(f.anilist_id as number, list);
  }

  const allIds = Array.from(new Set([...trackedLibraryIds, ...followsByAnime.keys()]));
  if (allIds.length === 0) {
    return { checked: 0, sent: 0 };
  }

  const { data: stateRows } = await admin
    .from('anime_watch_state')
    .select('anilist_id, last_status, last_start_date, last_checked_at')
    .in('anilist_id', allIds);

  const stateMap = new Map<
    number,
    { last_status: string | null; last_start_date: string | null; last_checked_at: string }
  >();
  for (const s of stateRows ?? []) {
    stateMap.set(s.anilist_id as number, {
      last_status: s.last_status as string | null,
      last_start_date: s.last_start_date as string | null,
      last_checked_at: s.last_checked_at as string,
    });
  }

  // Prioritize never-checked or oldest-checked anime, capped at MAX_PER_RUN
  allIds.sort((a, b) => {
    const sa = stateMap.get(a)?.last_checked_at ?? '';
    const sb = stateMap.get(b)?.last_checked_at ?? '';
    return sa.localeCompare(sb);
  });
  const batchIds = allIds.slice(0, MAX_PER_RUN);

  const animeList = await getAnimeByIds(batchIds);
  const nowIso = new Date().toISOString();

  for (const anime of animeList) {
    const prev = stateMap.get(anime.id);
    const newStartDate = formatStartDateString(anime.startDate);
    const prevStartDate = prev?.last_start_date ?? null;

    await admin.from('anime_watch_state').upsert(
      {
        anilist_id: anime.id,
        last_status: anime.rawStatus ?? null,
        next_airing_at: anime.nextEpisode?.airingAt ?? null,
        next_episode: anime.nextEpisode?.episode ?? null,
        last_start_date: newStartDate,
        episodes_total: anime.episodes ?? null,
        last_checked_at: nowIso,
      },
      { onConflict: 'anilist_id' },
    );

    // 1. Finished airing check (Watching bell ON + Plan to Watch)
    if (prev?.last_status && prev.last_status !== 'FINISHED' && anime.rawStatus === 'FINISHED') {
      sent += await sendFinishedAiringForAnime({ admin, tgMap, appUrl, anime });
    }

    // 2. Follow date confirmed / changed / started airing
    const followers = followsByAnime.get(anime.id) ?? [];
    if (followers.length > 0) {
      for (const f of followers) {
        const currentFollowDate = (f.start_date as string | null) ?? prevStartDate;
        const link = `${appUrl}/anime/${anime.id}`;

        if (anime.rawStatus === 'RELEASING' && prev?.last_status === 'NOT_YET_RELEASED') {
          const ok = await sendDedupedTelegramCard({
            admin,
            tgMap,
            userId: f.user_id as string,
            type: 'release_day',
            anilistId: anime.id,
            malId: anime.malId,
            title: anime.title,
            imageUrl: anime.image || null,
            dedupeKey: `released-${anime.id}`,
            plainMessage: `${anime.title} is now airing!`,
            htmlCaption: `<b>🎉 Now Airing</b>\n<b>${escapeTelegramHtml(anime.title)}</b>\nEpisode 1 is out now!`,
            inlineKeyboard: [
              [
                { text: 'Start watching', callback_data: `s:${anime.id}` },
                { text: 'Unfollow', callback_data: `u:${anime.id}` },
              ],
              [{ text: 'View Anime', url: link }],
            ],
          });
          if (ok) sent += 1;
        } else if (!isFullDate(currentFollowDate) && isFullDate(newStartDate)) {
          const label = formatStartDateLabel(newStartDate);
          const ok = await sendDedupedTelegramCard({
            admin,
            tgMap,
            userId: f.user_id as string,
            type: 'date_confirmed',
            anilistId: anime.id,
            malId: anime.malId,
            title: anime.title,
            imageUrl: anime.image || null,
            dedupeKey: `confirmed-${newStartDate}`,
            plainMessage: `Release date confirmed for ${anime.title}: ${label}.`,
            htmlCaption: `<b>📅 Release Date Confirmed</b>\n<b>${escapeTelegramHtml(anime.title)}</b>\nPremieres on ${escapeTelegramHtml(label)}.`,
            inlineKeyboard: [
              [
                { text: 'View Anime', url: link },
                { text: 'Unfollow', callback_data: `u:${anime.id}` },
              ],
            ],
          });
          if (ok) sent += 1;
        } else if (currentFollowDate && newStartDate && currentFollowDate !== newStartDate) {
          const label = formatStartDateLabel(newStartDate);
          const ok = await sendDedupedTelegramCard({
            admin,
            tgMap,
            userId: f.user_id as string,
            type: 'date_changed',
            anilistId: anime.id,
            malId: anime.malId,
            title: anime.title,
            imageUrl: anime.image || null,
            dedupeKey: `changed-${currentFollowDate}-${newStartDate}`,
            plainMessage: `Release date updated for ${anime.title}: ${label}.`,
            htmlCaption: `<b>🔄 Release Date Updated</b>\n<b>${escapeTelegramHtml(anime.title)}</b>\nNew release date: ${escapeTelegramHtml(label)}.`,
            inlineKeyboard: [
              [
                { text: 'View Anime', url: link },
                { text: 'Unfollow', callback_data: `u:${anime.id}` },
              ],
            ],
          });
          if (ok) sent += 1;
        }

        if (currentFollowDate !== newStartDate) {
          await admin
            .from('release_follows')
            .update({
              start_date: newStartDate,
              airing_status: anime.status,
              sent_day_before: false,
              sent_release_day: false,
              updated_at: nowIso,
            })
            .eq('id', f.id);
        }
      }
    }
  }

  return { checked: animeList.length, sent };
}

async function handleCron(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const auth = req.headers.get('authorization')?.trim();
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(req.url);
  const job = url.searchParams.get('job') ?? 'episodes';

  const admin = createAdminClient();
  const tgMap = await getActiveTelegramMap(admin);

  if (job === 'daily') {
    const daily = await runDailyJob(admin, tgMap);
    return NextResponse.json({ ok: true, job: 'daily', ...daily });
  }

  if (job === 'all') {
    const episodes = await runEpisodesJob(admin, tgMap);
    const daily = await runDailyJob(admin, tgMap);
    return NextResponse.json({ ok: true, job: 'all', episodes, daily });
  }

  const episodes = await runEpisodesJob(admin, tgMap);
  return NextResponse.json({ ok: true, job: 'episodes', ...episodes });
}

export async function POST(req: Request) {
  return handleCron(req);
}

export async function GET(req: Request) {
  return handleCron(req);
}
