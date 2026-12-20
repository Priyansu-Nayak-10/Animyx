export function resolveValidTimezone(raw?: string | null): string {
  const candidate = raw?.trim();
  if (!candidate) return 'UTC';
  try {
    Intl.DateTimeFormat(undefined, { timeZone: candidate });
    return candidate;
  } catch {
    return 'UTC';
  }
}

export function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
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

export function getLocalDateParts(
  nowMs: number,
  timeZone?: string | null,
): { year: number; month: number; day: number; hour: number; weekday: number; dateStr: string } {
  const tz = resolveValidTimezone(timeZone);
  const dt = new Date(nowMs);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  }).formatToParts(dt);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }

  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const rawHour = Number(map.hour);
  const hour = rawHour === 24 ? 0 : rawHour;
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const weekday = weekdayMap[map.weekday ?? ''] ?? dt.getUTCDay();
  const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return { year, month, day, hour, weekday, dateStr };
}

export function isInQuietHours(
  nowMs: number,
  timeZone: string | null | undefined,
  startHour: number | null | undefined,
  endHour: number | null | undefined,
): boolean {
  if (
    startHour == null ||
    endHour == null ||
    !Number.isInteger(startHour) ||
    !Number.isInteger(endHour) ||
    startHour < 0 ||
    startHour > 23 ||
    endHour < 0 ||
    endHour > 23 ||
    startHour === endHour
  ) {
    return false;
  }

  const { hour } = getLocalDateParts(nowMs, timeZone);
  if (startHour < endHour) {
    return hour >= startHour && hour < endHour;
  }
  // Overnight window (e.g. 23 -> 7)
  return hour >= startHour || hour < endHour;
}

export function quietEndUtc(
  nowMs: number,
  timeZone: string | null | undefined,
  startHour: number,
  endHour: number,
): string {
  const tz = resolveValidTimezone(timeZone);
  const { year, month, day, hour } = getLocalDateParts(nowMs, tz);

  // If overnight window and we're in the evening portion (hour >= startHour), end is tomorrow
  const addDays = startHour > endHour && hour >= startHour ? 1 : 0;
  const guess = Date.UTC(year, month - 1, day + addDays, endHour, 0, 0, 0);
  const offset1 = getTimeZoneOffsetMs(new Date(guess), tz);
  let targetMs = guess - offset1;
  // Refine once for DST transitions
  const offset2 = getTimeZoneOffsetMs(new Date(targetMs), tz);
  targetMs = guess - offset2;

  if (targetMs <= nowMs) {
    targetMs = nowMs + 60 * 60 * 1000;
  }
  return new Date(targetMs).toISOString();
}
