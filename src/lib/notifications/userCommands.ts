import { createAdminClient } from '@/lib/supabase/admin';
import {
  getAppBaseUrl,
  escapeTelegramHtml,
  type InlineKeyboardButton,
} from '@/lib/notifications/telegram';
import { getLocalDateParts, resolveValidTimezone } from '@/lib/notifications/quietHours';
import { readPersistentCache } from '@/lib/anilist/persistentCache';
import {
  getWeeklyAiringScheduleWithFallback,
} from '@/lib/anilist/client';
import { getAnimeUpdatesWithFallback, type AnimeUpdateItem } from '@/lib/anilist/features';
import { getCachedPopularAnimeIndex } from '@/lib/anilist/searchIndex';
import { rankSearchResults } from '@/lib/anilist/searchRank';
import { searchReleasedAnimeWithCorrection } from '@/lib/anilist/searchTypo';
import type { AiringScheduleEntry, Anime } from '@/lib/anilist/types';
import { getDayBoundsUnix } from '@/lib/notifications/todaySchedule';

export const ITEMS_PER_PAGE = 5;

export const QUIET_TIMEZONE_PRESETS: Array<{ code: string; tz: string; label: string }> = [
  { code: 'utc', tz: 'UTC', label: 'UTC' },
  { code: 'ist', tz: 'Asia/Kolkata', label: 'Asia/Kolkata (IST)' },
  { code: 'jst', tz: 'Asia/Tokyo', label: 'Asia/Tokyo (JST)' },
  { code: 'sgt', tz: 'Asia/Singapore', label: 'Asia/Singapore' },
  { code: 'lon', tz: 'Europe/London', label: 'Europe/London' },
  { code: 'ber', tz: 'Europe/Berlin', label: 'Europe/Berlin' },
  { code: 'nyc', tz: 'America/New_York', label: 'America/New_York' },
  { code: 'chi', tz: 'America/Chicago', label: 'America/Chicago' },
  { code: 'lax', tz: 'America/Los_Angeles', label: 'America/Los_Angeles' },
  { code: 'syd', tz: 'Australia/Sydney', label: 'Australia/Sydney' },
];

export const QUIET_HOUR_PRESETS: Array<{ code: string; start: number | null; end: number | null; label: string }> = [
  { code: '22-7', start: 22, end: 7, label: '22:00–07:00' },
  { code: '23-7', start: 23, end: 7, label: '23:00–07:00' },
  { code: '0-8', start: 0, end: 8, label: '00:00–08:00' },
  { code: 'off', start: null, end: null, label: 'Off' },
];

export function paginateItems<T>(
  items: T[],
  requestedPage: number,
  perPage: number = ITEMS_PER_PAGE,
): { pageItems: T[]; page: number; totalPages: number } {
  const totalPages = Math.max(1, Math.ceil(items.length / perPage));
  const page = Math.min(Math.max(1, Math.trunc(requestedPage || 1)), totalPages);
  const start = (page - 1) * perPage;
  return {
    pageItems: items.slice(start, start + perPage),
    page,
    totalPages,
  };
}

export function buildPaginationRow(
  cmdCode: 'w' | 'c' | 'd' | 'n' | 'u',
  page: number,
  totalPages: number,
): InlineKeyboardButton[] {
  if (totalPages <= 1) return [];
  const row: InlineKeyboardButton[] = [];
  if (page > 1) {
    row.push({ text: '⬅️ Prev', callback_data: `pg:${cmdCode}:${page - 1}` });
  }
  row.push({ text: `${page}/${totalPages}`, callback_data: `pg:${cmdCode}:${page}` });
  if (page < totalPages) {
    row.push({ text: 'Next ➡️', callback_data: `pg:${cmdCode}:${page + 1}` });
  }
  return row;
}

export interface UserCommandReply {
  html: string;
  inlineKeyboard?: InlineKeyboardButton[][];
}

export async function buildUserStatusReply(userId: string): Promise<UserCommandReply> {
  const admin = createAdminClient();
  const [{ data: profile }, { data: link }] = await Promise.all([
    admin
      .from('profiles')
      .select(
        'timezone, notify_new_episode, notify_final_episode, notify_sequel, notify_dub, quiet_start_hour, quiet_end_hour, digest_frequency',
      )
      .eq('id', userId)
      .maybeSingle(),
    admin
      .from('telegram_links')
      .select('chat_id, send_enabled, linked_at')
      .eq('user_id', userId)
      .maybeSingle(),
  ]);

  const tz = resolveValidTimezone(profile?.timezone as string | null);
  const linked = Boolean(link?.chat_id);
  const paused = link?.send_enabled === false;
  const ep = profile?.notify_new_episode !== false ? 'ON' : 'OFF';
  const fin =
    profile?.notify_final_episode === undefined || profile?.notify_final_episode === null
      ? ep
      : profile.notify_final_episode !== false
        ? 'ON'
        : 'OFF';
  const seq = profile?.notify_sequel !== false ? 'ON' : 'OFF';
  const dub = profile?.notify_dub !== false ? 'ON' : 'OFF';
  const qStart = profile?.quiet_start_hour as number | null | undefined;
  const qEnd = profile?.quiet_end_hour as number | null | undefined;
  const quietText =
    qStart != null && qEnd != null
      ? `${String(qStart).padStart(2, '0')}:00–${String(qEnd).padStart(2, '0')}:00`
      : 'Off';
  const digest = (profile?.digest_frequency as string | undefined) || 'off';

  const html = [
    '<b>Animyx Account Status</b>',
    `• Telegram: ${linked ? (paused ? '⏸ Paused (/start to resume or Settings)' : '✅ Connected') : '❌ Not connected'}`,
    `• Timezone: <code>${escapeTelegramHtml(tz)}</code>`,
    `• Alerts: Ep ${ep} | Final ${fin} | Sequel ${seq} | Dub ${dub}`,
    `• Quiet hours: ${escapeTelegramHtml(quietText)}`,
    `• Digest: ${escapeTelegramHtml(digest)}`,
  ].join('\n');

  return { html };
}

export async function buildLibraryListReply(
  userId: string,
  status: 'watching' | 'completed',
  requestedPage = 1,
): Promise<UserCommandReply> {
  const admin = createAdminClient();
  const { data: rows } = await admin
    .from('library_entries')
    .select('anilist_id, title, episodes_total, airing_status, notify_episodes')
    .eq('user_id', userId)
    .eq('status', status)
    .order('updated_at', { ascending: false });

  const all = rows ?? [];
  const label = status === 'watching' ? 'Watching' : 'Completed';
  if (all.length === 0) {
    return { html: `<b>Your ${label} List</b>\n\nNothing here yet.` };
  }

  const { pageItems, page, totalPages } = paginateItems(all, requestedPage);
  const appUrl = getAppBaseUrl();
  const lines = pageItems.map((r, i) => {
    const idx = (page - 1) * ITEMS_PER_PAGE + i + 1;
    const title = (r.title as string | null) || `Anime #${r.anilist_id}`;
    const url = `${appUrl}/anime/${r.anilist_id}`;
    const bell = status === 'watching' ? (r.notify_episodes !== false ? ' 🔔' : ' 🔕') : '';
    const eps = r.episodes_total ? ` (${r.episodes_total} eps)` : '';
    return `${idx}. <a href="${escapeTelegramHtml(url)}">${escapeTelegramHtml(title)}</a>${escapeTelegramHtml(eps)}${bell}`;
  });

  const pgRow = buildPaginationRow(status === 'watching' ? 'w' : 'c', page, totalPages);
  return {
    html: `<b>Your ${label} List (${all.length})</b>\n\n${lines.join('\n')}`,
    ...(pgRow.length > 0 ? { inlineKeyboard: [pgRow] } : {}),
  };
}

export async function buildDubWatchReply(
  userId: string,
  requestedPage = 1,
): Promise<UserCommandReply> {
  const admin = createAdminClient();
  const { data: rows } = await admin
    .from('dub_watches')
    .select('anilist_id, title, last_dub_status, airing_status')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  const all = rows ?? [];
  if (all.length === 0) {
    return { html: '<b>Your Dub Watch List</b>\n\nNothing in Dub Watch yet.' };
  }

  const { pageItems, page, totalPages } = paginateItems(all, requestedPage);
  const appUrl = getAppBaseUrl();
  const lines = pageItems.map((r, i) => {
    const idx = (page - 1) * ITEMS_PER_PAGE + i + 1;
    const title = (r.title as string | null) || `Anime #${r.anilist_id}`;
    const dubLabel =
      r.last_dub_status === 'full'
        ? 'Full DUB'
        : r.last_dub_status === 'partial'
          ? 'Partial DUB'
          : 'SUB only';
    const url = `${appUrl}/anime/${r.anilist_id}`;
    return `${idx}. <a href="${escapeTelegramHtml(url)}">${escapeTelegramHtml(title)}</a> — ${escapeTelegramHtml(dubLabel)}`;
  });

  const pgRow = buildPaginationRow('d', page, totalPages);
  return {
    html: `<b>Your Dub Watch List (${all.length})</b>\n\n${lines.join('\n')}`,
    ...(pgRow.length > 0 ? { inlineKeyboard: [pgRow] } : {}),
  };
}

async function getScheduleCachedFirst(nowMs: number): Promise<AiringScheduleEntry[]> {
  const cached = await readPersistentCache<AiringScheduleEntry[]>(
    'airing_schedule_cache',
    'latest_week',
  );
  if (cached?.data && Array.isArray(cached.data) && cached.data.length > 0) {
    return cached.data;
  }
  const startUnix = Math.floor(nowMs / 1000) - 3600;
  const endUnix = startUnix + 7 * 86400;
  const live = await getWeeklyAiringScheduleWithFallback(startUnix, endUnix);
  return live.entries ?? [];
}

export async function buildNextEpisodesReply(
  userId: string,
  requestedPage = 1,
  nowMs: number = Date.now(),
): Promise<UserCommandReply> {
  const admin = createAdminClient();
  const [{ data: profile }, { data: entries }] = await Promise.all([
    admin.from('profiles').select('timezone').eq('id', userId).maybeSingle(),
    admin
      .from('library_entries')
      .select('anilist_id, title')
      .eq('user_id', userId)
      .eq('status', 'watching'),
  ]);

  const tz = resolveValidTimezone(profile?.timezone as string | null);
  const watchingIds = new Set((entries ?? []).map((e) => e.anilist_id as number));
  if (watchingIds.size === 0) {
    return { html: '<b>Upcoming Episodes</b>\n\nYour Watching list is empty.' };
  }

  const nowSec = Math.floor(nowMs / 1000);
  const schedule = await getScheduleCachedFirst(nowMs).catch(() => []);
  const upcoming = schedule
    .filter((s) => watchingIds.has(s.media.id) && s.airingAt >= nowSec)
    .sort((a, b) => a.airingAt - b.airingAt);

  if (upcoming.length === 0) {
    return {
      html: `<b>Upcoming Episodes (${escapeTelegramHtml(tz)})</b>\n\nNo upcoming episodes cached for your Watching list right now.`,
    };
  }

  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  const { pageItems, page, totalPages } = paginateItems(upcoming, requestedPage);
  const appUrl = getAppBaseUrl();
  const lines = pageItems.map((item, i) => {
    const idx = (page - 1) * ITEMS_PER_PAGE + i + 1;
    const when = fmt.format(new Date(item.airingAt * 1000));
    const url = `${appUrl}/anime/${item.media.id}`;
    return `${idx}. <a href="${escapeTelegramHtml(url)}">${escapeTelegramHtml(item.media.title)}</a> — Ep ${item.episode} (${escapeTelegramHtml(when)})`;
  });

  const pgRow = buildPaginationRow('n', page, totalPages);
  return {
    html: `<b>Upcoming Episodes (${escapeTelegramHtml(tz)})</b>\n\n${lines.join('\n')}`,
    ...(pgRow.length > 0 ? { inlineKeyboard: [pgRow] } : {}),
  };
}

export async function buildCalendarReply(
  userId: string,
  selectedDateStr?: string,
  nowMs: number = Date.now(),
): Promise<UserCommandReply> {
  const admin = createAdminClient();
  const [{ data: profile }, { data: entries }] = await Promise.all([
    admin.from('profiles').select('timezone').eq('id', userId).maybeSingle(),
    admin
      .from('library_entries')
      .select('anilist_id, title')
      .eq('user_id', userId)
      .eq('status', 'watching'),
  ]);

  const tz = resolveValidTimezone(profile?.timezone as string | null);
  const watchingIds = new Set((entries ?? []).map((e) => e.anilist_id as number));
  const titleById = new Map<number, string>(
    (entries ?? []).map((e) => [e.anilist_id as number, (e.title as string | null) || 'Untitled']),
  );

  // Build 7 rolling days in user's timezone
  const days: Array<{ dateStr: string; label: string; startUnix: number; endUnix: number }> = [];
  for (let d = 0; d < 7; d += 1) {
    const probe = new Date(nowMs + d * 86400_000);
    const bounds = getDayBoundsUnix(probe, tz);
    const label = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      weekday: 'short',
      day: 'numeric',
    }).format(probe);
    days.push({ dateStr: bounds.dateLabel, label, startUnix: bounds.startUnix, endUnix: bounds.endUnix });
  }

  const activeDay = days.find((d) => d.dateStr === selectedDateStr) ?? days[0];
  const dayButtons: InlineKeyboardButton[][] = [
    days.slice(0, 4).map((d) => ({
      text: d.dateStr === activeDay.dateStr ? `• ${d.label}` : d.label,
      callback_data: `cal:${d.dateStr}`,
    })),
    days.slice(4).map((d) => ({
      text: d.dateStr === activeDay.dateStr ? `• ${d.label}` : d.label,
      callback_data: `cal:${d.dateStr}`,
    })),
  ];

  if (watchingIds.size === 0) {
    return {
      html: `<b>Calendar (${escapeTelegramHtml(tz)})</b>\n\nYour Watching list is empty.`,
      inlineKeyboard: dayButtons,
    };
  }

  const schedule = await getScheduleCachedFirst(nowMs).catch(() => []);
  const items = schedule
    .filter(
      (s) =>
        watchingIds.has(s.media.id) &&
        s.airingAt >= activeDay.startUnix &&
        s.airingAt < activeDay.endUnix,
    )
    .sort((a, b) => a.airingAt - b.airingAt);

  const timeFmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  const appUrl = getAppBaseUrl();
  const body =
    items.length === 0
      ? 'Nothing from your Watching list airs on this day.'
      : items
          .map((item) => {
            const title = item.media.title || titleById.get(item.media.id) || 'Untitled';
            const localTime = timeFmt.format(new Date(item.airingAt * 1000));
            return `• <a href="${escapeTelegramHtml(`${appUrl}/anime/${item.media.id}`)}">${escapeTelegramHtml(title)}</a> — Ep ${item.episode} (${escapeTelegramHtml(localTime)})`;
          })
          .join('\n');

  return {
    html: `<b>Calendar — ${escapeTelegramHtml(activeDay.dateStr)} (${escapeTelegramHtml(tz)})</b>\n\n${body}`,
    inlineKeyboard: dayButtons,
  };
}

export async function buildUpdatesReply(requestedPage = 1): Promise<UserCommandReply> {
  let updates: AnimeUpdateItem[] = [];
  const cached = await readPersistentCache<{ updates: AnimeUpdateItem[] }>(
    'anime_updates_cache',
    'latest_updates',
  );
  if (cached?.data?.updates && cached.data.updates.length > 0) {
    updates = cached.data.updates;
  } else {
    const live = await getAnimeUpdatesWithFallback().catch(() => ({ data: null }));
    updates = live.data?.updates ?? [];
  }

  if (updates.length === 0) {
    return { html: '<b>Latest Anime Updates</b>\n\nNo updates cached right now. Try again shortly.' };
  }

  const { pageItems, page, totalPages } = paginateItems(updates, requestedPage);
  const appUrl = getAppBaseUrl();
  const lines = pageItems.map((u, i) => {
    const idx = (page - 1) * ITEMS_PER_PAGE + i + 1;
    const url = `${appUrl}/anime/${u.animeId}`;
    return `${idx}. <a href="${escapeTelegramHtml(url)}">${escapeTelegramHtml(u.title)}</a> — ${escapeTelegramHtml(u.headline)}`;
  });

  const pgRow = buildPaginationRow('u', page, totalPages);
  return {
    html: `<b>Latest Anime Updates</b>\n\n${lines.join('\n')}`,
    ...(pgRow.length > 0 ? { inlineKeyboard: [pgRow] } : {}),
  };
}

export async function buildSearchReply(query: string): Promise<UserCommandReply> {
  const clean = query.trim();
  if (!clean) {
    return { html: 'Usage: <code>/search &lt;anime title&gt;</code>' };
  }

  let results: Anime[] = [];
  const popularIndex = await getCachedPopularAnimeIndex().catch(() => []);
  if (popularIndex.length > 0) {
    results = rankSearchResults([], clean, 5, popularIndex);
  }

  if (results.length === 0) {
    const live = await searchReleasedAnimeWithCorrection({ q: clean, page: 1, limit: 5 }, true).catch(
      () => null,
    );
    results = (live?.data ?? []).slice(0, 5);
  }

  if (results.length === 0) {
    return { html: `No anime found for <b>${escapeTelegramHtml(clean)}</b>.` };
  }

  const appUrl = getAppBaseUrl();
  const lines = results.map((a, i) => {
    const year = a.year ? ` (${a.year})` : '';
    const fmt = a.format ? ` · ${a.format}` : '';
    const url = `${appUrl}/anime/${a.id}`;
    return `${i + 1}. <a href="${escapeTelegramHtml(url)}">${escapeTelegramHtml(a.title)}</a>${escapeTelegramHtml(year + fmt)}`;
  });

  const buttons: InlineKeyboardButton[][] = results.map((a) => [
    {
      text: `+ Plan to Watch: ${a.title.slice(0, 28)}`,
      callback_data: `p:${a.id}`,
    },
  ]);

  return {
    html: `<b>Search results for "${escapeTelegramHtml(clean)}"</b>\n\n${lines.join('\n')}`,
    inlineKeyboard: buttons,
  };
}

export async function buildAlertsPrefsReply(userId: string): Promise<UserCommandReply> {
  const admin = createAdminClient();
  const primary = await admin
    .from('profiles')
    .select('notify_new_episode, notify_final_episode, notify_sequel, notify_dub, notify_ptw_monthly')
    .eq('id', userId)
    .maybeSingle();

  let profile = primary.data as Record<string, unknown> | null;
  if (primary.error) {
    const fallback = await admin
      .from('profiles')
      .select('notify_new_episode, notify_final_episode, notify_sequel, notify_dub')
      .eq('id', userId)
      .maybeSingle();
    profile = fallback.data as Record<string, unknown> | null;
  }

  const ep = profile?.notify_new_episode !== false;
  const fin =
    profile?.notify_final_episode === undefined || profile?.notify_final_episode === null
      ? ep
      : profile.notify_final_episode !== false;
  const seq = profile?.notify_sequel !== false;
  const dub = profile?.notify_dub !== false;
  const ptw = profile?.notify_ptw_monthly !== false;

  const badge = (on: boolean) => (on ? '✅ ON' : '❌ OFF');
  return {
    html: '<b>Notification Preferences</b>\nTap any button below to toggle:',
    inlineKeyboard: [
      [
        { text: `Episode: ${badge(ep)}`, callback_data: 't:ep' },
        { text: `Final Ep: ${badge(fin)}`, callback_data: 't:fin' },
      ],
      [
        { text: `Sequel: ${badge(seq)}`, callback_data: 't:seq' },
        { text: `Dub: ${badge(dub)}`, callback_data: 't:dub' },
      ],
      [
        { text: `Plan to Watch (Monthly): ${badge(ptw)}`, callback_data: 't:ptw' },
      ],
    ],
  };
}

export async function buildQuietPrefsReply(userId: string): Promise<UserCommandReply> {
  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('timezone, quiet_start_hour, quiet_end_hour')
    .eq('id', userId)
    .maybeSingle();

  const tz = resolveValidTimezone(profile?.timezone as string | null);
  const qStart = profile?.quiet_start_hour as number | null | undefined;
  const qEnd = profile?.quiet_end_hour as number | null | undefined;
  const quietLabel =
    qStart != null && qEnd != null
      ? `${String(qStart).padStart(2, '0')}:00–${String(qEnd).padStart(2, '0')}:00`
      : 'Off';

  const hourRow: InlineKeyboardButton[] = QUIET_HOUR_PRESETS.map((p) => ({
    text:
      (p.start === qStart && p.end === qEnd) || (p.code === 'off' && qStart == null)
        ? `• ${p.label}`
        : p.label,
    callback_data: `q:${p.code}`,
  }));

  const tzRows: InlineKeyboardButton[][] = [];
  for (let i = 0; i < QUIET_TIMEZONE_PRESETS.length; i += 2) {
    tzRows.push(
      QUIET_TIMEZONE_PRESETS.slice(i, i + 2).map((item) => ({
        text: item.tz === tz ? `• ${item.label}` : item.label,
        callback_data: `tz:${item.code}`,
      })),
    );
  }

  return {
    html: [
      '<b>Quiet Hours &amp; Timezone</b>',
      `• Current window: <b>${escapeTelegramHtml(quietLabel)}</b>`,
      `• Timezone: <code>${escapeTelegramHtml(tz)}</code>`,
      '<i>Alerts during quiet hours are delayed until the window ends, never dropped.</i>',
    ].join('\n'),
    inlineKeyboard: [hourRow, ...tzRows],
  };
}

export async function buildDigestPrefsReply(userId: string): Promise<UserCommandReply> {
  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('digest_frequency, timezone')
    .eq('id', userId)
    .maybeSingle();

  const freq = (profile?.digest_frequency as string | undefined) || 'off';
  const tz = resolveValidTimezone(profile?.timezone as string | null);

  return {
    html: [
      '<b>Release Digest</b>',
      `• Current: <b>${escapeTelegramHtml(freq)}</b> (9:00 AM ${escapeTelegramHtml(tz)})`,
      '• Daily: every day at 09:00 local time',
      '• Weekly: Mondays at 09:00 local time',
    ].join('\n'),
    inlineKeyboard: [
      [
        { text: freq === 'off' ? '• Off' : 'Off', callback_data: 'd:off' },
        { text: freq === 'daily' ? '• Daily' : 'Daily', callback_data: 'd:daily' },
        { text: freq === 'weekly' ? '• Weekly' : 'Weekly', callback_data: 'd:weekly' },
      ],
    ],
  };
}

export { getLocalDateParts };
