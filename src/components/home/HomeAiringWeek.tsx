'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { AiringScheduleEntry } from '@/lib/anilist/types';
import { useLibrary, type LibraryEntry } from '@/components/providers/LibraryProvider';
import { useDubStatus } from '@/lib/dubs/useDubStatus';
import { CardStatusBadge, SubDubBadges, hasAnimeReleasedEpisode } from '@/components/ui/CardStatusBadge';
import { cn, getAnimeTitle, getPosterUrl } from '@/lib/utils';
import { SectionHeader } from './SectionHeader';

function AiringWeekCard({
  entry,
  time,
  nowSec,
  isToday,
  isNextHighlight,
  libEntry,
}: {
  entry: AiringScheduleEntry;
  time: string;
  nowSec: number | null;
  isToday: boolean;
  isNextHighlight: boolean;
  libEntry: LibraryEntry | undefined;
}) {
  const title = getAnimeTitle(entry.media);
  const poster = getPosterUrl(entry.media);
  const isFuture = nowSec !== null && entry.airingAt > nowSec;
  const dubStatus = useDubStatus(entry.media.malId);
  const hasSub = hasAnimeReleasedEpisode({
    rawStatus: entry.media.rawStatus,
    status: entry.media.status,
    nextEpisode: entry.media.nextEpisode,
    nowSec,
  });
  const hasDub = dubStatus === 'full' || dubStatus === 'partial';

  return (
    <Link
      href={`/anime/${entry.media.id}`}
      className={cn(
        'flex min-h-[92px] items-center gap-3.5 rounded-2xl border bg-card p-3.5 transition-all focus-visible:outline-2 focus-visible:outline-accent motion-reduce:transition-none',
        isToday
          ? 'border-[#7c3aed]/55 shadow-[0_0_16px_rgba(124,58,237,0.2)] hover:border-[#a855f7] hover:shadow-[0_0_24px_rgba(168,85,247,0.38)] focus-visible:shadow-[0_0_24px_rgba(168,85,247,0.38)] motion-reduce:shadow-none'
          : 'border-border hover:border-accent/60',
      )}
    >
      <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-xl bg-elevated">
        {poster ? (
          <Image
            src={poster}
            alt={title}
            fill
            unoptimized
            sizes="48px"
            className="object-cover"
          />
        ) : (
          <div className="accent-gradient flex h-full w-full items-center justify-center font-heading text-base font-bold text-white">
            {title.slice(0, 1)}
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center justify-between gap-1.5">
          <p className="line-clamp-1 font-heading text-sm font-semibold text-text">
            {title}
          </p>
          {libEntry && <CardStatusBadge status={libEntry.status} iconOnly className="shrink-0" />}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted tabular-nums">
          <span>
            Ep {entry.episode} · {time}
          </span>
          {typeof entry.media.score === 'number' && entry.media.score > 0 && (
            <span className="font-semibold text-text">
              <span className="text-[#fbbf24]">★</span> {entry.media.score.toFixed(1)}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {isFuture && nowSec !== null ? (
            <span
              className={cn(
                'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums',
                isNextHighlight
                  ? 'accent-gradient text-white'
                  : 'border border-border bg-elevated text-accent',
              )}
            >
              {isNextHighlight ? `Next · ${formatCountdown(entry.airingAt - nowSec)}` : formatCountdown(entry.airingAt - nowSec)}
            </span>
          ) : (
            <span className="inline-block text-[11px] font-medium text-muted">
              Aired
            </span>
          )}
          <SubDubBadges hasSub={hasSub} hasDub={hasDub} compact />
        </div>
      </div>
    </Link>
  );
}

const WEEKDAYS = [
  { key: 'monday', short: 'Mon' },
  { key: 'tuesday', short: 'Tue' },
  { key: 'wednesday', short: 'Wed' },
  { key: 'thursday', short: 'Thu' },
  { key: 'friday', short: 'Fri' },
  { key: 'saturday', short: 'Sat' },
  { key: 'sunday', short: 'Sun' },
] as const;

type WeekdayKey = (typeof WEEKDAYS)[number]['key'];

function getDatePartsInTz(date: Date, tz: string): {
  weekday: WeekdayKey;
  dayNum: number;
  isoDate: string;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      weekday: 'long',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const map = new Map(parts.map((p) => [p.type, p.value]));
    const wdName = (map.get('weekday') ?? 'Monday').toLowerCase();
    const weekday =
      WEEKDAYS.find((d) => d.key === wdName)?.key ?? 'monday';
    const dayNum = Number(map.get('day') ?? date.getDate());
    const isoDate = `${map.get('year') ?? date.getFullYear()}-${map.get('month') ?? '01'}-${map.get('day') ?? '01'}`;
    return { weekday, dayNum, isoDate };
  } catch {
    return {
      weekday: 'monday',
      dayNum: date.getDate(),
      isoDate: date.toISOString().slice(0, 10),
    };
  }
}

function formatTime24(unixSec: number, tz: string): string {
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

function formatTimezoneSummary(tz: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'shortOffset',
    }).formatToParts(new Date());
    const offset = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'UTC';
    const shortName =
      tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta'
        ? 'IST'
        : new Intl.DateTimeFormat('en-US', {
            timeZone: tz,
            timeZoneName: 'short',
          })
            .formatToParts(new Date())
            .find((p) => p.type === 'timeZoneName')?.value ?? tz;
    return `${shortName} (${offset.replace('GMT', 'UTC')})`;
  } catch {
    return tz;
  }
}

function formatCountdown(diffSec: number): string {
  if (diffSec <= 60) return 'in <1m';
  const totalMins = Math.floor(diffSec / 60);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return hours > 0 ? `in ${days}d ${hours}h` : `in ${days}d`;
  if (hours > 0) return mins > 0 ? `in ${hours}h ${mins}m` : `in ${hours}h`;
  return `in ${mins}m`;
}

export function HomeAiringWeek({ schedule }: { schedule: AiringScheduleEntry[] }) {
  const { user, entries, profileTimezone } = useLibrary();
  const [scope, setScope] = useState<'all' | 'mine'>('all');
  const [selectedDay, setSelectedDay] = useState<WeekdayKey | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [browserTz, setBrowserTz] = useState('UTC');

  const userTz = profileTimezone || browserTz;
  const stripRef = useRef<HTMLDivElement>(null);
  const todayBtnRef = useRef<HTMLButtonElement>(null);
  const didAutoScrollToday = useRef(false);

  useEffect(() => {
    const update = () => setNowMs(Date.now());
    const init = window.setTimeout(() => {
      update();
      try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (tz) setBrowserTz(tz);
      } catch {
        // Keep UTC fallback
      }
    }, 0);
    const timer = window.setInterval(update, 30_000);
    return () => {
      window.clearTimeout(init);
      window.clearInterval(timer);
    };
  }, []);

  const todayInfo = useMemo(() => {
    if (nowMs === null) return null;
    return getDatePartsInTz(new Date(nowMs), userTz);
  }, [nowMs, userTz]);

  useEffect(() => {
    if (!todayInfo || didAutoScrollToday.current) return;
    const container = stripRef.current;
    const btn = todayBtnRef.current;
    if (!container || !btn) return;
    didAutoScrollToday.current = true;
    const target = btn.offsetLeft - (container.clientWidth - btn.offsetWidth) / 2;
    container.scrollLeft = Math.max(0, target);
  }, [todayInfo]);

  const weekDays = useMemo(() => {
    if (!todayInfo || nowMs === null) {
      return WEEKDAYS.map((d) => ({
        key: d.key,
        short: d.short,
        dayNum: null as number | null,
        isToday: false,
      }));
    }
    const todayIdx = WEEKDAYS.findIndex((d) => d.key === todayInfo.weekday);
    return WEEKDAYS.map((d, idx) => {
      const offsetDays = idx - todayIdx;
      const targetDate = new Date(nowMs + offsetDays * 86_400_000);
      const parts = getDatePartsInTz(targetDate, userTz);
      return {
        key: d.key,
        short: d.short,
        dayNum: parts.dayNum,
        isToday: idx === todayIdx,
      };
    });
  }, [nowMs, todayInfo, userTz]);

  const activeDay: WeekdayKey =
    selectedDay ?? todayInfo?.weekday ?? 'monday';

  const byDay = useMemo(() => {
    const grouped: Record<
      WeekdayKey,
      Array<{ entry: AiringScheduleEntry; time: string; followed: boolean }>
    > = {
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
      const { weekday } = getDatePartsInTz(new Date(item.airingAt * 1000), userTz);
      const dedupeKey = `${weekday}:${item.media.id}`;
      if (seenPerDay.has(dedupeKey)) continue;
      seenPerDay.add(dedupeKey);

      const followed = Boolean(user && entries.has(item.media.id));
      if (scope === 'mine' && !followed) continue;

      grouped[weekday].push({
        entry: item,
        time: formatTime24(item.airingAt, userTz),
        followed,
      });
    }

    const nowSec = nowMs !== null ? Math.floor(nowMs / 1000) : null;
    for (const d of WEEKDAYS) {
      grouped[d.key].sort((a, b) => {
        if (nowSec !== null) {
          const aFuture = a.entry.airingAt > nowSec;
          const bFuture = b.entry.airingAt > nowSec;
          if (aFuture !== bFuture) return aFuture ? -1 : 1;
        }
        if (a.followed !== b.followed) return a.followed ? -1 : 1;
        return a.entry.airingAt - b.entry.airingAt;
      });
    }

    return grouped;
  }, [schedule, user, entries, userTz, scope, nowMs]);

  const dayItems = byDay[activeDay].slice(0, 3);
  const nowSec = nowMs !== null ? Math.floor(nowMs / 1000) : null;
  const activeDayMeta = weekDays.find((d) => d.key === activeDay);
  const subtitle =
    nowMs !== null
      ? `Times shown in ${formatTimezoneSummary(userTz)}`
      : 'Times shown in your local timezone';

  const rightSlot = (
    <div
      role="group"
      aria-label="Filter schedule by scope"
      className="inline-flex items-center rounded-full border border-border bg-card p-0.5"
    >
      <button
        type="button"
        aria-pressed={scope === 'all'}
        onClick={() => setScope('all')}
        className={cn(
          'rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer',
          scope === 'all' ? 'accent-gradient text-white' : 'text-muted hover:text-text',
        )}
      >
        All
      </button>
      <button
        type="button"
        aria-pressed={scope === 'mine'}
        onClick={() => setScope('mine')}
        className={cn(
          'rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer',
          scope === 'mine' ? 'accent-gradient text-white' : 'text-muted hover:text-text',
        )}
      >
        My list
      </button>
    </div>
  );

  return (
    <section className="space-y-3.5">
      <SectionHeader
        title="Airing this week"
        subtitle={subtitle}
        href="/calendar"
        linkLabel="Full calendar"
        rightSlot={rightSlot}
      />

      {/* 7-day selector strip */}
      <div
        ref={stripRef}
        className="no-scrollbar grid grid-flow-col auto-cols-[minmax(88px,1fr)] gap-2 overflow-x-auto pb-1 md:grid-flow-row md:grid-cols-7 md:overflow-visible md:pb-0"
      >
        {weekDays.map((day) => {
          const isSelected = day.key === activeDay;
          return (
            <button
              key={day.key}
              ref={day.isToday ? todayBtnRef : undefined}
              type="button"
              onClick={() => setSelectedDay(day.key)}
              aria-pressed={isSelected}
              className={cn(
                'flex flex-col items-center justify-center rounded-xl border px-3 py-2.5 text-center transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-accent motion-reduce:transition-none',
                day.isToday && isSelected
                  ? 'border-[#a855f7] bg-[#7c3aed]/15 text-text shadow-[0_0_20px_rgba(168,85,247,0.34)] hover:shadow-[0_0_26px_rgba(192,38,211,0.5)] focus-visible:shadow-[0_0_26px_rgba(192,38,211,0.5)] motion-reduce:shadow-none'
                  : day.isToday
                    ? 'border-[#7c3aed]/65 bg-[#7c3aed]/10 text-text shadow-[0_0_16px_rgba(124,58,237,0.24)] hover:border-[#a855f7] hover:shadow-[0_0_24px_rgba(168,85,247,0.42)] focus-visible:shadow-[0_0_24px_rgba(168,85,247,0.42)] motion-reduce:shadow-none'
                    : isSelected
                      ? 'border-accent bg-accent/10 text-text shadow-[0_0_16px_rgba(124,58,237,0.2)] motion-reduce:shadow-none'
                      : 'border-border bg-card text-muted hover:border-accent/40 hover:text-text',
              )}
            >
              <span
                className={cn(
                  'text-[11px] font-medium',
                  day.isToday ? 'text-accent' : 'text-muted',
                )}
              >
                {day.isToday ? `Today · ${day.short}` : day.short}
              </span>
              <span className="mt-0.5 font-heading text-sm font-bold text-text tabular-nums">
                {day.dayNum ?? '—'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Up to 3 episode cards (3/row desktop, 2/row tablet, 1/row mobile) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {dayItems.length === 0 ? (
          <div className="flex min-h-[92px] items-center justify-center rounded-2xl border border-border bg-card px-4 text-center text-xs text-muted sm:col-span-2 lg:col-span-3">
            {scope === 'mine'
              ? 'No anime from your library airing on this day.'
              : 'No scheduled episodes found for this day.'}
          </div>
        ) : (
          dayItems.map(({ entry, time }, idx) => {
            const isFuture = nowSec !== null && entry.airingAt > nowSec;
            const isNextHighlight = Boolean(activeDayMeta?.isToday && isFuture && idx === 0);

            return (
              <AiringWeekCard
                key={entry.id}
                entry={entry}
                time={time}
                nowSec={nowSec}
                isToday={Boolean(activeDayMeta?.isToday)}
                isNextHighlight={isNextHighlight}
                libEntry={entries.get(entry.media.id)}
              />
            );
          })
        )}
      </div>
    </section>
  );
}
