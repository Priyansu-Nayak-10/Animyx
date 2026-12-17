import { getWeeklyAiringSchedule } from '@/lib/anilist/client';
import { createAdminClient } from '@/lib/supabase/admin';
import { escapeTelegramHtml, getAppBaseUrl } from '@/lib/notifications/telegram';

function resolveValidTimezone(raw?: string | null): string {
  const candidate = raw?.trim();
  if (!candidate) return 'UTC';
  try {
    Intl.DateTimeFormat(undefined, { timeZone: candidate });
    return candidate;
  } catch {
    return 'UTC';
  }
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      map[p.type] = Number(p.value);
    }
  }
  const asUtc = Date.UTC(
    map.year,
    map.month - 1,
    map.day,
    map.hour === 24 ? 0 : map.hour,
    map.minute,
    map.second,
  );
  return asUtc - date.getTime();
}

export function getDayBoundsUnix(now: Date, timeZone: string): {
  startUnix: number;
  endUnix: number;
  dateLabel: string;
} {
  const dateLabel = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);

  const [y, m, d] = dateLabel.split('-').map(Number);

  const startGuess = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
  const startOffset = getTimeZoneOffsetMs(startGuess, timeZone);
  const startMs = startGuess.getTime() - startOffset;

  const endGuess = new Date(Date.UTC(y, m - 1, d + 1, 0, 0, 0));
  const endOffset = getTimeZoneOffsetMs(endGuess, timeZone);
  const endMs = endGuess.getTime() - endOffset;

  return {
    startUnix: Math.floor(startMs / 1000),
    endUnix: Math.floor(endMs / 1000),
    dateLabel,
  };
}

export async function buildTodayEpisodesHtml(userId: string): Promise<string> {
  const admin = createAdminClient();

  const [{ data: profile }, { data: entries }] = await Promise.all([
    admin.from('profiles').select('timezone').eq('id', userId).maybeSingle(),
    admin
      .from('library_entries')
      .select('anilist_id, title')
      .eq('user_id', userId)
      .eq('status', 'watching')
      .eq('notify_episodes', true),
  ]);

  const timeZone = resolveValidTimezone(profile?.timezone as string | null);
  const titleById = new Map<number, string>();
  for (const row of entries ?? []) {
    const id = row.anilist_id as number;
    if (Number.isInteger(id) && id > 0) {
      titleById.set(id, (row.title as string | null) || 'Untitled Anime');
    }
  }

  if (titleById.size === 0) {
    return (
      `<b>Today's Episodes (${escapeTelegramHtml(timeZone)})</b>\n` +
      'No active Watching anime with episode alerts enabled. Add shows to Watching to see them here.'
    );
  }

  const now = new Date();
  const nowUnix = Math.floor(now.getTime() / 1000);
  const { startUnix, endUnix } = getDayBoundsUnix(now, timeZone);

  let schedule;
  try {
    schedule = await getWeeklyAiringSchedule(startUnix, endUnix);
  } catch {
    return 'Could not fetch today’s airing schedule right now. Please try again in a moment.';
  }

  const todaysItems = schedule
    .filter(
      (item) =>
        titleById.has(item.media.id) &&
        item.airingAt >= startUnix &&
        item.airingAt < endUnix,
    )
    .sort((a, b) => a.airingAt - b.airingAt);

  if (todaysItems.length === 0) {
    return (
      `<b>Today's Episodes (${escapeTelegramHtml(timeZone)})</b>\n` +
      'Nothing from your Watching list is airing today.'
    );
  }

  const timeFmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  const appUrl = getAppBaseUrl();

  const lines = todaysItems.map((item) => {
    const title = item.media.title || titleById.get(item.media.id) || 'Untitled Anime';
    const localTime = timeFmt.format(new Date(item.airingAt * 1000));
    const statusTag = item.airingAt <= nowUnix ? '✅ Aired' : '⏳ Upcoming';
    const link = `${appUrl}/anime/${item.media.id}`;
    return `• <a href="${escapeTelegramHtml(link)}">${escapeTelegramHtml(title)}</a> — Ep ${item.episode} (${escapeTelegramHtml(localTime)} · ${statusTag})`;
  });

  return (
    `<b>Today's Episodes (${escapeTelegramHtml(timeZone)})</b>\n\n` +
    lines.join('\n')
  );
}
