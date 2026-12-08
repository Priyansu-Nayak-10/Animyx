'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import type { AiringScheduleEntry } from '@/lib/anilist/types';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { cn, getAnimeTitle } from '@/lib/utils';
import { SectionHeader } from './SectionHeader';

const WEEKDAYS = [
  { key: 'monday', label: 'Mon' },
  { key: 'tuesday', label: 'Tue' },
  { key: 'wednesday', label: 'Wed' },
  { key: 'thursday', label: 'Thu' },
  { key: 'friday', label: 'Fri' },
  { key: 'saturday', label: 'Sat' },
  { key: 'sunday', label: 'Sun' },
] as const;

type WeekdayKey = (typeof WEEKDAYS)[number]['key'];

function getWeekdayKey(date: Date, tz: string): WeekdayKey {
  try {
    const name = new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      timeZone: tz,
    })
      .format(date)
      .toLowerCase();
    const found = WEEKDAYS.find((d) => d.key === name);
    return found ? found.key : 'monday';
  } catch {
    return 'monday';
  }
}

function formatTime24(unixSec: number, tz: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(unixSec * 1000));
  } catch {
    return new Date(unixSec * 1000).toISOString().slice(11, 16);
  }
}

export function HomeAiringWeek({ schedule }: { schedule: AiringScheduleEntry[] }) {
  const { user, entries, wishlist, profileTimezone } = useLibrary();

  const userTz = useMemo(() => {
    if (profileTimezone) return profileTimezone;
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  }, [profileTimezone]);

  const todayKey = useMemo(() => getWeekdayKey(new Date(), userTz), [userTz]);

  const byDay = useMemo(() => {
    const grouped: Record<WeekdayKey, Array<{ entry: AiringScheduleEntry; time: string; followed: boolean }>> = {
      monday: [],
      tuesday: [],
      wednesday: [],
      thursday: [],
      friday: [],
      saturday: [],
      sunday: [],
    };

    const seenPerDay = new Set<string>();
    for (const item of schedule) {
      if (!item.airingAt) continue;
      const dayKey = getWeekdayKey(new Date(item.airingAt * 1000), userTz);
      const dedupeKey = `${dayKey}:${item.media.id}`;
      if (seenPerDay.has(dedupeKey)) continue;
      seenPerDay.add(dedupeKey);

      const followed = Boolean(
        user && (entries.has(item.media.id) || wishlist.has(item.media.id)),
      );
      grouped[dayKey].push({
        entry: item,
        time: formatTime24(item.airingAt, userTz),
        followed,
      });
    }

    const picked: Record<WeekdayKey, Array<{ entry: AiringScheduleEntry; time: string; followed: boolean }>> = {
      monday: [],
      tuesday: [],
      wednesday: [],
      thursday: [],
      friday: [],
      saturday: [],
      sunday: [],
    };

    for (const d of WEEKDAYS) {
      const list = grouped[d.key];
      list.sort((a, b) => {
        if (a.followed !== b.followed) return a.followed ? -1 : 1;
        return (b.entry.media.score ?? 0) - (a.entry.media.score ?? 0);
      });
      picked[d.key] = list.slice(0, 2);
    }

    return picked;
  }, [schedule, user, entries, wishlist, userTz]);

  return (
    <section className="space-y-4">
      <SectionHeader
        title="Airing this week"
        subtitle="Your weekly schedule."
        href="/calendar"
        linkLabel="Full calendar"
      />

      {/* Desktop 7-column grid */}
      <div className="hidden gap-2.5 md:grid md:grid-cols-7">
        {WEEKDAYS.map((day) => {
          const isToday = day.key === todayKey;
          const items = byDay[day.key];
          return (
            <div key={day.key} className="min-w-0 space-y-2">
              <p
                className={cn(
                  'px-1 text-xs font-semibold',
                  isToday ? 'text-accent' : 'text-muted',
                )}
              >
                {day.label}
              </p>
              <div className="space-y-2">
                {items.length === 0 ? (
                  <div className="rounded-xl border border-border/60 bg-surface/50 px-3 py-4 text-[11px] text-muted">
                    No shows
                  </div>
                ) : (
                  items.map(({ entry, time, followed }) => (
                    <Link
                      key={entry.id}
                      href={`/anime/${entry.media.id}`}
                      className={cn(
                        'block rounded-xl border bg-surface p-2.5 transition-colors hover:border-accent/60',
                        followed ? 'border-accent/50' : 'border-border',
                      )}
                    >
                      <p className="truncate text-xs font-semibold text-text">
                        {getAnimeTitle(entry.media)}
                      </p>
                      <p className="mt-1 text-[11px] text-muted tabular-nums">
                        Ep {entry.episode} · {time}
                      </p>
                    </Link>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Mobile vertical list grouped by day */}
      <div className="space-y-3 md:hidden">
        {WEEKDAYS.map((day) => {
          const items = byDay[day.key];
          if (items.length === 0) return null;
          const isToday = day.key === todayKey;
          return (
            <div key={day.key} className="space-y-1.5">
              <p className={cn('text-xs font-semibold', isToday ? 'text-accent' : 'text-muted')}>
                {day.label}
              </p>
              <div className="grid grid-cols-1 gap-2">
                {items.map(({ entry, time, followed }) => (
                  <Link
                    key={entry.id}
                    href={`/anime/${entry.media.id}`}
                    className={cn(
                      'flex min-h-11 items-center justify-between gap-3 rounded-xl border bg-surface px-3.5 py-2.5',
                      followed ? 'border-accent/50' : 'border-border',
                    )}
                  >
                    <span className="truncate text-xs font-semibold text-text">
                      {getAnimeTitle(entry.media)}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted tabular-nums">
                      Ep {entry.episode} · {time}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-muted">Times shown in your timezone: {userTz}</p>
    </section>
  );
}
