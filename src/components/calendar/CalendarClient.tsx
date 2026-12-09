'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Play,
  Radio,
} from 'lucide-react';
import type { AiringScheduleEntry, Anime } from '@/lib/anilist/types';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionError } from '@/components/ui/SectionError';
import { Tabs } from '@/components/ui/Tabs';
import { cn, getAnimeTitle } from '@/lib/utils';

export type ScheduleDay =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

const DAYS: Array<{ key: ScheduleDay; short: string; label: string; kanji: string }> = [
  { key: 'monday', short: 'MON', label: 'Monday', kanji: '月' },
  { key: 'tuesday', short: 'TUE', label: 'Tuesday', kanji: '火' },
  { key: 'wednesday', short: 'WED', label: 'Wednesday', kanji: '水' },
  { key: 'thursday', short: 'THU', label: 'Thursday', kanji: '木' },
  { key: 'friday', short: 'FRI', label: 'Friday', kanji: '金' },
  { key: 'saturday', short: 'SAT', label: 'Saturday', kanji: '土' },
  { key: 'sunday', short: 'SUN', label: 'Sunday', kanji: '日' },
];

const INITIAL_VISIBLE = 8;

function getDayKeyForDate(date: Date, tz: string): ScheduleDay {
  try {
    const weekday = new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      timeZone: tz,
    })
      .format(date)
      .toLowerCase();
    const match = DAYS.find((d) => d.key === weekday);
    return match ? match.key : 'monday';
  } catch {
    return 'monday';
  }
}

function getYmdInTz(date: Date, tz: string): string {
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

function formatMonthDayUpper(date: Date, tz: string): string {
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

function formatLiveClock(date: Date, tz: string): string {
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

interface TimelineEntry {
  anime: Anime;
  episode: number;
  airingAt: number;
  localTime: string;
}

export function CalendarClient({
  initialDay,
  initialEntries,
  initialUpcoming = [],
  upcomingError = false,
}: {
  initialDay: ScheduleDay;
  initialEntries: AiringScheduleEntry[];
  initialUpcoming?: Anime[];
  upcomingError?: boolean;
}) {
  const { user, entries, profileTimezone, openSignInPrompt } = useLibrary();

  const browserTz = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  }, []);
  const userTz = profileTimezone || browserTz;
  const todayKey = useMemo(() => getDayKeyForDate(new Date(), userTz), [userTz]);
  const todayYmd = useMemo(() => getYmdInTz(new Date(), userTz), [userTz]);

  const [selectedDay, setSelectedDay] = useState<ScheduleDay>(initialDay);
  const [weekOffset, setWeekOffset] = useState(0);
  const [followingOnly, setFollowingOnly] = useState(false);
  const [activeTab, setActiveTab] = useState<'schedule' | 'upcoming'>('schedule');
  const [expandedDay, setExpandedDay] = useState(false);

  // Cache weekly entries by weekOffset so navigating back/forward is instant
  const weekCacheRef = useRef<Map<number, AiringScheduleEntry[]>>(
    new Map([[0, initialEntries]]),
  );
  const [weekEntries, setWeekEntries] = useState<AiringScheduleEntry[]>(initialEntries);
  const [weekLoading, setWeekLoading] = useState(false);
  const [weekError, setWeekError] = useState(false);

  // Live clock (client-only interval to avoid SSR hydration mismatch)
  const [nowMs, setNowMs] = useState<number | null>(null);
  useEffect(() => {
    const initId = window.setTimeout(() => setNowMs(Date.now()), 0);
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      window.clearTimeout(initId);
      window.clearInterval(id);
    };
  }, []);

  const [initialNowSec] = useState(() => Math.floor(Date.now() / 1000));
  const nowSec = nowMs ? Math.floor(nowMs / 1000) : initialNowSec;

  // Compute Monday..Sunday dates for the active weekOffset in userTz
  const weekDays = useMemo(() => {
    const now = new Date();
    const currentKey = getDayKeyForDate(now, userTz);
    const currentIndex = DAYS.findIndex((d) => d.key === currentKey);
    const offsetToMonday = currentIndex >= 0 ? -currentIndex : 0;
    const baseMs = now.getTime() + (offsetToMonday + weekOffset * 7) * 86400 * 1000;

    return DAYS.map((meta, idx) => {
      const d = new Date(baseMs + idx * 86400 * 1000);
      return {
        ...meta,
        dateObj: d,
        dateLabel: formatMonthDayUpper(d, userTz),
        ymd: getYmdInTz(d, userTz),
      };
    });
  }, [userTz, weekOffset]);

  const weekRangeLabel = useMemo(() => {
    if (weekDays.length < 7) return '';
    return `${weekDays[0].dateLabel} – ${weekDays[6].dateLabel}`;
  }, [weekDays]);

  // Fetch week data when weekOffset changes
  const handleChangeWeek = async (nextOffset: number) => {
    setWeekOffset(nextOffset);
    setExpandedDay(false);
    setWeekError(false);

    const cached = weekCacheRef.current.get(nextOffset);
    if (cached) {
      setWeekEntries(cached);
      return;
    }

    const now = new Date();
    const currentKey = getDayKeyForDate(now, userTz);
    const currentIndex = DAYS.findIndex((d) => d.key === currentKey);
    const offsetToMonday = currentIndex >= 0 ? -currentIndex : 0;
    const mondayMs = now.getTime() + (offsetToMonday + nextOffset * 7) * 86400 * 1000;
    const startSec = Math.floor(mondayMs / 1000) - 86400;
    const endSec = Math.floor(mondayMs / 1000) + 8 * 86400;

    setWeekLoading(true);
    try {
      const res = await fetch(`/api/schedule?start=${startSec}&end=${endSec}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { entries: AiringScheduleEntry[] };
      const list = json.entries ?? [];
      weekCacheRef.current.set(nextOffset, list);
      setWeekEntries(list);
    } catch (err) {
      console.error('[calendar] week fetch failed:', err);
      setWeekError(true);
    } finally {
      setWeekLoading(false);
    }
  };

  const handleSelectToday = () => {
    setSelectedDay(todayKey);
    setExpandedDay(false);
    if (weekOffset !== 0) {
      void handleChangeWeek(0);
    }
  };

  // Nearest upcoming airing show banner ("Up next in x min") from current week
  const upNext = useMemo(() => {
    const future = initialEntries
      .filter((e) => e.airingAt > nowSec)
      .sort((a, b) => a.airingAt - b.airingAt);
    const nearest = future[0];
    if (!nearest) return null;
    const diffMin = Math.max(1, Math.round((nearest.airingAt - nowSec) / 60));
    const label =
      diffMin >= 60
        ? `${Math.floor(diffMin / 60)}h ${diffMin % 60}m`
        : `${diffMin} min`;
    return {
      anime: nearest.media,
      episode: nearest.episode,
      inLabel: label,
    };
  }, [initialEntries, nowSec]);

  const filteredEntries = useMemo(() => {
    if (!followingOnly) return weekEntries;
    return weekEntries.filter((item) => entries.has(item.media.id));
  }, [weekEntries, followingOnly, entries]);

  // Group deduplicated entries by YYYY-MM-DD in userTz
  const entriesByYmd = useMemo(() => {
    const map = new Map<string, TimelineEntry[]>();
    const seen = new Set<string>();

    for (const item of filteredEntries) {
      if (!item.airingAt || item.airingAt <= 0) continue;
      const ymd = getYmdInTz(new Date(item.airingAt * 1000), userTz);
      const dedupeKey = `${ymd}:${item.media.id}:${item.episode}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const list = map.get(ymd) ?? [];
      list.push({
        anime: item.media,
        episode: item.episode,
        airingAt: item.airingAt,
        localTime: formatTime24(item.airingAt, userTz),
      });
      map.set(ymd, list);
    }

    for (const list of map.values()) {
      list.sort((a, b) => a.airingAt - b.airingAt);
    }
    return map;
  }, [filteredEntries, userTz]);

  // Days that have followed shows in the active week
  const followedYmds = useMemo(() => {
    const set = new Set<string>();
    for (const item of weekEntries) {
      if (!entries.has(item.media.id) || !item.airingAt) continue;
      set.add(getYmdInTz(new Date(item.airingAt * 1000), userTz));
    }
    return set;
  }, [weekEntries, entries, userTz]);

  const selectedDayMeta = weekDays.find((d) => d.key === selectedDay) ?? weekDays[0];
  const dayEntries = selectedDayMeta ? entriesByYmd.get(selectedDayMeta.ymd) ?? [] : [];
  const visibleEntries = expandedDay ? dayEntries : dayEntries.slice(0, INITIAL_VISIBLE);
  const remainingCount = Math.max(0, dayEntries.length - INITIAL_VISIBLE);

  // Highlight the next upcoming episode in the list, or the first row if all have aired
  const highlightedIndex = useMemo(() => {
    const nextIdx = visibleEntries.findIndex((e) => e.airingAt > nowSec);
    return nextIdx >= 0 ? nextIdx : 0;
  }, [visibleEntries, nowSec]);

  const handleToggleFollowing = () => {
    if (!user) {
      openSignInPrompt();
      return;
    }
    setFollowingOnly((v) => !v);
  };

  return (
    <div className="space-y-5">
      {/* Top Bar: Tabs + Following Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          ariaLabel="Calendar views"
          items={[
            { key: 'schedule', label: 'Weekly Schedule' },
            { key: 'upcoming', label: 'Upcoming', count: initialUpcoming.length },
          ]}
          activeKey={activeTab}
          onChange={setActiveTab}
          className="pb-0"
        />

        {activeTab === 'schedule' && (
          <button
            type="button"
            aria-pressed={followingOnly}
            onClick={handleToggleFollowing}
            className={cn(
              'min-h-11 rounded-xl border px-3.5 text-xs font-medium transition-colors cursor-pointer',
              followingOnly
                ? 'accent-gradient border-transparent text-white'
                : 'border-border bg-surface text-muted hover:text-text',
            )}
          >
            Following only
          </button>
        )}
      </div>

      {activeTab === 'upcoming' ? (
        upcomingError ? (
          <SectionError title="Upcoming Anime" message="Can't reach the anime service right now." />
        ) : initialUpcoming.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No upcoming anime found"
            message="Check back soon for newly announced seasonal releases."
          />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {initialUpcoming.map((anime, idx) => (
              <AnimeCard key={anime.id} anime={anime} index={idx} compact />
            ))}
          </div>
        )
      ) : (
        <>
          {/* Up Next Banner */}
          {upNext && (
            <Link
              href={`/anime/${upNext.anime.id}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-surface px-5 py-3.5 transition-colors hover:border-accent"
            >
              <div className="flex items-center gap-3">
                <span className="accent-gradient inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white">
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  Up next in {upNext.inLabel}
                </span>
                <span className="text-sm font-semibold text-text">
                  {getAnimeTitle(upNext.anime)} • Episode {upNext.episode}
                </span>
              </div>
              <span className="text-xs font-medium text-accent">View details →</span>
            </Link>
          )}

          {/* New Estimated Schedule Card */}
          <section className="overflow-hidden rounded-2xl border border-border bg-[#0b0b12] shadow-2xl">
            {/* Header & Day Strip with Subtle Diagonal Lines + Purple Glow */}
            <div
              className="relative border-b border-white/[0.06] px-4 pt-5 pb-5 sm:px-6 sm:pt-6"
              style={{
                backgroundImage: [
                  'radial-gradient(ellipse 65% 85% at 50% 0%, rgba(147, 51, 234, 0.24), transparent 70%)',
                  'repeating-linear-gradient(125deg, rgba(168, 85, 247, 0.04) 0px, rgba(168, 85, 247, 0.04) 1px, transparent 1px, transparent 14px)',
                ].join(', '),
              }}
            >
              {/* Subtle dot-matrix accent in top-right */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-0 h-32 w-64 opacity-25"
                style={{
                  backgroundImage:
                    'radial-gradient(rgba(192, 132, 252, 0.55) 1px, transparent 1px)',
                  backgroundSize: '10px 10px',
                  maskImage: 'linear-gradient(to bottom left, black, transparent 75%)',
                  WebkitMaskImage: 'linear-gradient(to bottom left, black, transparent 75%)',
                }}
              />

              {/* Title Row + Week Controls */}
              <div className="relative flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-heading flex items-center gap-2 text-xl font-bold tracking-wider uppercase sm:text-2xl">
                    <span className="bg-gradient-to-r from-white via-purple-100 to-fuchsia-300 bg-clip-text text-transparent">
                      ESTIMATED SCHEDULE
                    </span>
                    <span aria-hidden="true" className="text-base text-fuchsia-400">
                      ✦
                    </span>
                  </h1>
                  <p className="mt-1 text-xs text-muted tabular-nums">
                    Now:{' '}
                    <span className="font-medium text-text/90">
                      {nowMs ? formatLiveClock(new Date(nowMs), userTz) : 'Loading time…'}
                    </span>{' '}
                    • <span className="text-muted">{userTz}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-label="Previous week"
                    onClick={() => void handleChangeWeek(weekOffset - 1)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-muted transition-colors hover:border-purple-400/50 hover:text-white cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>

                  <span className="min-w-[126px] text-center font-heading text-xs font-bold tracking-wider text-white uppercase tabular-nums">
                    {weekRangeLabel}
                  </span>

                  <button
                    type="button"
                    aria-label="Next week"
                    onClick={() => void handleChangeWeek(weekOffset + 1)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-muted transition-colors hover:border-purple-400/50 hover:text-white cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleSelectToday}
                    className="ml-1 h-9 rounded-lg border border-purple-400/40 bg-purple-500/10 px-3.5 font-heading text-[11px] font-bold tracking-widest text-white uppercase transition-colors hover:border-purple-400 hover:bg-purple-500/20 cursor-pointer"
                  >
                    TODAY
                  </button>
                </div>
              </div>

              {/* 7-Day Selector Cards (MON - SUN) */}
              <div
                role="tablist"
                aria-label="Days of week"
                className="no-scrollbar relative mt-5 flex items-end gap-2.5 overflow-x-auto pt-2 pb-1 sm:grid sm:grid-cols-7 sm:overflow-visible sm:pb-0"
              >
                {weekDays.map((tile) => {
                  const active = tile.key === selectedDay;
                  const isToday = tile.ymd === todayYmd;
                  const count = (entriesByYmd.get(tile.ymd) ?? []).length;
                  const hasFollowed = followedYmds.has(tile.ymd);

                  return (
                    <button
                      key={tile.key}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => {
                        setSelectedDay(tile.key);
                        setExpandedDay(false);
                      }}
                      style={{
                        clipPath:
                          'polygon(0 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%)',
                      }}
                      className={cn(
                        'relative flex min-w-[112px] shrink-0 flex-col justify-between overflow-hidden px-3.5 text-left transition-all cursor-pointer sm:min-w-0',
                        active
                          ? 'min-h-[98px] -translate-y-0.5 bg-gradient-to-br from-[#8b5cf6] via-[#a855f7] to-[#d946ef] py-3 text-white shadow-[0_8px_30px_rgba(168,85,247,0.45)]'
                          : 'min-h-[88px] bg-[#14141f]/90 py-2.5 text-muted hover:bg-[#1a1a28]',
                      )}
                    >
                      {/* Subtle border highlight on inactive cards */}
                      {!active && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 border border-white/[0.06]"
                        />
                      )}

                      {/* Japanese weekday kanji watermark */}
                      <span
                        aria-hidden="true"
                        className={cn(
                          'pointer-events-none absolute right-1 -bottom-2 select-none font-heading text-[52px] font-bold leading-none',
                          active ? 'text-white/25' : 'text-white/[0.06]',
                        )}
                      >
                        {tile.kanji}
                      </span>

                      <div className="relative flex items-center justify-between gap-1.5">
                        <span
                          className={cn(
                            'text-[11px] font-medium tracking-wider uppercase tabular-nums',
                            active ? 'text-white/95' : 'text-muted/85',
                          )}
                        >
                          {tile.dateLabel}
                        </span>

                        <div className="flex items-center gap-1.5">
                          {isToday && (
                            <span
                              className={cn(
                                'rounded-full px-2 py-0.5 font-heading text-[9px] font-bold tracking-wider uppercase',
                                active
                                  ? 'bg-white text-[#7e22ce]'
                                  : 'bg-white/90 text-[#7e22ce]',
                              )}
                            >
                              TODAY
                            </span>
                          )}
                          {hasFollowed && !isToday && (
                            <span
                              aria-label="Contains followed anime"
                              className={cn(
                                'h-1.5 w-1.5 rounded-full',
                                active ? 'bg-white' : 'bg-accent',
                              )}
                            />
                          )}
                        </div>
                      </div>

                      <div
                        className={cn(
                          'relative font-heading text-2xl font-bold tracking-tight leading-none sm:text-[28px]',
                          active ? 'text-white' : 'text-[#a6a4c0]',
                        )}
                      >
                        {tile.short}
                      </div>

                      <div
                        className={cn(
                          'relative text-[11px] font-medium tabular-nums',
                          active ? 'text-white/90' : 'text-muted/75',
                        )}
                      >
                        {count} {count === 1 ? 'episode' : 'episodes'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Timeline Body */}
            <div className="relative min-h-[260px] px-4 py-6 sm:px-6 sm:py-7">
              {/* Large Background Kanji Watermark for Selected Day */}
              {selectedDayMeta && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-4 right-6 select-none font-heading text-[160px] font-bold leading-none text-purple-500/[0.04] sm:text-[220px]"
                >
                  {selectedDayMeta.kanji}
                </div>
              )}

              {weekLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-16 w-full animate-pulse rounded-xl bg-white/[0.04]"
                    />
                  ))}
                </div>
              ) : weekError ? (
                <SectionError
                  title="Schedule Unavailable"
                  message="Could not load that week's schedule."
                />
              ) : visibleEntries.length === 0 ? (
                <EmptyState
                  icon={CalendarDays}
                  title="No scheduled anime"
                  message={
                    followingOnly
                      ? 'None of your followed anime air on this day.'
                      : 'No airing broadcasts found for this day.'
                  }
                  actionLabel={followingOnly ? 'Show all anime' : undefined}
                  onAction={followingOnly ? () => setFollowingOnly(false) : undefined}
                />
              ) : (
                <div className="relative">
                  <div className="space-y-3">
                    {visibleEntries.map((item, idx) => {
                      const title = getAnimeTitle(item.anime);
                      const isAired = item.airingAt <= nowSec;
                      const isHighlighted = idx === highlightedIndex;
                      const isFollowed = entries.has(item.anime.id);

                      return (
                        <div
                          key={`${item.anime.id}-${item.episode}-${item.airingAt}`}
                          className="relative flex items-stretch gap-3 sm:gap-5"
                        >
                          {/* Left Time Label */}
                          <div className="flex w-12 shrink-0 items-center justify-end sm:w-14">
                            <span
                              className={cn(
                                'font-heading text-xs font-bold tabular-nums sm:text-sm',
                                isHighlighted ? 'text-purple-200' : 'text-purple-300/60',
                              )}
                            >
                              {item.localTime}
                            </span>
                          </div>

                          {/* Timeline Vertical Line + Dot */}
                          <div className="relative flex w-4 shrink-0 items-center justify-center">
                            <div
                              aria-hidden="true"
                              className={cn(
                                'absolute left-1/2 w-[2px] -translate-x-1/2 bg-purple-500/25',
                                idx === 0 ? 'top-1/2 bottom-0' : idx === visibleEntries.length - 1 ? 'top-0 bottom-1/2' : 'inset-y-0',
                              )}
                            />
                            <span
                              aria-hidden="true"
                              className={cn(
                                'relative z-10 h-2.5 w-2.5 rounded-full transition-colors',
                                isHighlighted
                                  ? 'bg-fuchsia-400 shadow-[0_0_10px_rgba(232,121,249,0.75)]'
                                  : 'bg-purple-400/50',
                              )}
                            />
                          </div>

                          {/* Episode Row Card */}
                          <Link
                            href={`/anime/${item.anime.id}`}
                            className={cn(
                              'group flex min-w-0 flex-1 items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-all',
                              isFollowed
                                ? 'border-accent/50 bg-[#171727]/95 ring-1 ring-accent/20 hover:border-accent'
                                : 'border-white/[0.06] bg-[#141420]/90 hover:border-purple-500/40 hover:bg-[#191928]',
                            )}
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-white transition-colors group-hover:text-purple-200 sm:text-[15px]">
                                {title}
                              </p>
                              <p className="mt-0.5 text-[10px] font-semibold tracking-wider text-muted/80 uppercase">
                                {isAired ? 'AIRED' : 'UPCOMING'}
                              </p>
                            </div>

                            <span
                              className={cn(
                                'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold tabular-nums transition-all',
                                isHighlighted
                                  ? 'bg-gradient-to-r from-[#7c3aed] to-[#a855f7] text-white shadow-[0_2px_14px_rgba(168,85,247,0.45)]'
                                  : 'border border-purple-500/20 bg-purple-500/10 text-purple-200/75 group-hover:border-purple-400/40 group-hover:text-white',
                              )}
                            >
                              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                              Episode {item.episode}
                            </span>
                          </Link>
                        </div>
                      );
                    })}
                  </div>

                  {/* Show More / Show Less */}
                  {remainingCount > 0 && (
                    <div className="mt-5 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setExpandedDay((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:text-white cursor-pointer"
                      >
                        {expandedDay ? (
                          <>
                            Show less <ChevronUp className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            Show {remainingCount} more <ChevronDown className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
