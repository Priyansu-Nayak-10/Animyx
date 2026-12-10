export type ScheduleDay =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

export const DAYS_META: Array<{
  key: ScheduleDay;
  short: string;
  label: string;
  kanji: string;
}> = [
  { key: 'monday', short: 'MON', label: 'Monday', kanji: '月' },
  { key: 'tuesday', short: 'TUE', label: 'Tuesday', kanji: '火' },
  { key: 'wednesday', short: 'WED', label: 'Wednesday', kanji: '水' },
  { key: 'thursday', short: 'THU', label: 'Thursday', kanji: '木' },
  { key: 'friday', short: 'FRI', label: 'Friday', kanji: '金' },
  { key: 'saturday', short: 'SAT', label: 'Saturday', kanji: '土' },
  { key: 'sunday', short: 'SUN', label: 'Sunday', kanji: '日' },
];

export interface RollingDayTile {
  ymd: string;
  key: ScheduleDay;
  short: string;
  label: string;
  kanji: string;
  dateLabel: string;
  isToday: boolean;
}

export function getDayKeyForDate(date: Date, tz: string): ScheduleDay {
  try {
    const weekday = new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      timeZone: tz,
    })
      .format(date)
      .toLowerCase();
    const match = DAYS_META.find((d) => d.key === weekday);
    return match ? match.key : 'monday';
  } catch {
    return 'monday';
  }
}

export function getYmdInTz(date: Date, tz: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatMonthDayUpper(date: Date, tz: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      month: 'short',
      day: '2-digit',
    }).formatToParts(date);
    const month = (parts.find((p) => p.type === 'month')?.value ?? '').toUpperCase();
    const day = parts.find((p) => p.type === 'day')?.value ?? '';
    return `${month} ${day}`;
  } catch {
    return date.toISOString().slice(5, 10);
  }
}

export function formatTime24(unixSec: number, tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(unixSec * 1000));
  } catch {
    return new Date(unixSec * 1000).toISOString().slice(11, 16);
  }
}

export function formatLiveClock(date: Date, tz: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    const wd = get('weekday').toUpperCase();
    const day = get('day');
    const month = get('month').toUpperCase();
    const year = get('year');
    const h = get('hour');
    const min = get('minute');
    const s = get('second');
    return `${wd}, ${day} ${month} ${year} • ${h}:${min}:${s}`;
  } catch {
    return date.toISOString().replace('T', ' • ').slice(0, 21);
  }
}

/**
 * Builds the rolling 7-day window starting at TODAY in `tz` (offset 0..6).
 * Uses noon UTC stepping from today's YMD in `tz` so DST transitions never skip/duplicate a day.
 */
export function buildRollingWindowDays(nowMs: number, tz: string): RollingDayTile[] {
  const todayYmd = getYmdInTz(new Date(nowMs), tz);
  const [y, m, d] = todayYmd.split('-').map(Number);
  const baseNoonUtc = Date.UTC(y || 1970, (m || 1) - 1, d || 1, 12, 0, 0);

  const tiles: RollingDayTile[] = [];
  for (let offset = 0; offset < 7; offset++) {
    const dt = new Date(baseNoonUtc + offset * 86400 * 1000);
    const key = getDayKeyForDate(dt, tz);
    const meta = DAYS_META.find((item) => item.key === key) ?? DAYS_META[0];
    const ymd = getYmdInTz(dt, tz);
    tiles.push({
      ymd,
      key,
      short: meta.short,
      label: meta.label,
      kanji: meta.kanji,
      dateLabel: formatMonthDayUpper(dt, tz),
      isToday: offset === 0,
    });
  }
  return tiles;
}

/**
 * Computes exact milliseconds from `nowMs` until the next local midnight (00:00:00) in `tz`.
 * Handles both DST-free zones (Asia/Calcutta) and DST transition days accurately.
 */
export function getMsUntilLocalMidnight(nowMs: number, tz: string): number {
  const currentYmd = getYmdInTz(new Date(nowMs), tz);
  // Binary-search the exact UTC ms where getYmdInTz flips from currentYmd to next day
  let lo = nowMs;
  let hi = nowMs + 26 * 3600 * 1000;
  // Narrow down in 1-minute steps first? Binary search in ms takes only ~27 iterations!
  while (hi - lo > 1000) {
    const mid = Math.floor((lo + hi) / 2);
    if (getYmdInTz(new Date(mid), tz) === currentYmd) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return Math.max(1000, hi - nowMs);
}

/**
 * For today: returns the first episode with airingAt > nowSec, or the last episode if all have aired.
 * For non-today or empty lists: returns -1.
 */
export function findNextEpisodeIndex(
  entries: Array<{ airingAt: number }>,
  nowSec: number,
  isToday: boolean,
): number {
  if (!isToday || entries.length === 0) return -1;
  const nextIdx = entries.findIndex((e) => e.airingAt > nowSec);
  return nextIdx >= 0 ? nextIdx : entries.length - 1;
}
