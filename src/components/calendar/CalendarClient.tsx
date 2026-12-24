'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CalendarDays } from 'lucide-react';
import type { AiringScheduleEntry, Anime } from '@/lib/anilist/types';
import type { CharacterBirthdayItem } from '@/lib/anilist/features';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { Paginator } from '@/components/discover/Paginator';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { AnimeCardSkeleton } from '@/components/ui/Skeletons';
import {
  doneTopLoader,
  failTopLoader,
  pulseTopLoader,
  startTopLoader,
} from '@/lib/topLoader';
import { cn } from '@/lib/utils';
import { useRollingSchedule } from '@/hooks/useRollingSchedule';
import {
  buildRollingWindowDays,
  findNextEpisodeIndex,
  formatLiveClock,
  formatTime24,
  getYmdInTz,
} from './scheduleUtils';
import { ScheduleTimeline, type TimelineEntry } from './ScheduleTimeline';
import { CalendarHero } from './CalendarHero';
import { CalendarTabs, type CalendarTabKey } from './CalendarTabs';
import { BirthdaysView } from './BirthdaysView';

function LiveClock({ tz, initialMs }: { tz: string; initialMs: number }) {
  const [clockMs, setClockMs] = useState<number>(initialMs);

  useEffect(() => {
    let id: number | null = null;
    const start = () => {
      if (id !== null) window.clearInterval(id);
      if (document.hidden) return;
      setClockMs(Date.now());
      id = window.setInterval(() => setClockMs(Date.now()), 1000);
    };
    const onVis = () => {
      if (document.hidden) {
        if (id !== null) {
          window.clearInterval(id);
          id = null;
        }
      } else {
        start();
      }
    };
    const initId = window.setTimeout(start, 0);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearTimeout(initId);
      if (id !== null) window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  return (
    <p className="mt-1 text-xs text-muted tabular-nums">
      Now:{' '}
      <span className="font-medium text-text/90">
        {formatLiveClock(new Date(clockMs), tz)}
      </span>{' '}
      • <span className="text-muted">{tz}</span>
    </p>
  );
}

export function CalendarClient({
  initialServerNowSec,
  initialEntries,
  initialUpcoming = [],
  initialUpcomingTotalPages = 1,
  initialBirthdays = [],
  upcomingError = false,
  simulatedNowMs,
}: {
  initialServerNowSec: number;
  initialEntries: AiringScheduleEntry[];
  initialUpcoming?: Anime[];
  initialUpcomingTotalPages?: number;
  initialBirthdays?: CharacterBirthdayItem[];
  upcomingError?: boolean;
  simulatedNowMs?: number;
}) {
  const { user, entries, profileTimezone, openSignInPrompt } = useLibrary();

  const [browserTz, setBrowserTz] = useState('UTC');
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (tz) setBrowserTz(tz);
      } catch {
        // Keep UTC fallback
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);
  const userTz = profileTimezone || browserTz;

  const searchParams = useSearchParams();
  const rawTab = searchParams.get('tab');
  const rawUpcomingPageRaw = Number.parseInt(searchParams.get('upcoming_page') || '1', 10);
  const initialUrlUpcomingPage =
    Number.isInteger(rawUpcomingPageRaw) && rawUpcomingPageRaw >= 1 ? rawUpcomingPageRaw : 1;

  const [scheduleEntries, setScheduleEntries] =
    useState<AiringScheduleEntry[]>(initialEntries);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState(false);

  const [upcomingItems, setUpcomingItems] = useState<Anime[]>(initialUpcoming);
  const [upcomingPage, setUpcomingPage] = useState(initialUrlUpcomingPage);
  const [upcomingTotalPages, setUpcomingTotalPages] = useState(
    Math.max(1, initialUpcomingTotalPages),
  );
  const [upcomingLoading, setUpcomingLoading] = useState(false);
  const [upcomingErr, setUpcomingErr] = useState<string | null>(
    upcomingError ? "Can't reach the anime service right now." : null,
  );
  const upcomingAbortRef = useRef<AbortController | null>(null);
  const upcomingReqIdRef = useRef(0);

  const syncCalendarUrl = useCallback(
    (updates: { tab?: CalendarTabKey; upcomingPage?: number }, push = false) => {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      if (updates.tab !== undefined) {
        if (updates.tab === 'birthdays') params.set('tab', 'birthdays');
        else params.delete('tab');
      }
      if (updates.upcomingPage !== undefined) {
        if (updates.upcomingPage > 1) params.set('upcoming_page', String(updates.upcomingPage));
        else params.delete('upcoming_page');
      }
      const qs = params.toString();
      const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (nextUrl !== currentUrl) {
        if (push) window.history.pushState(null, '', nextUrl);
        else window.history.replaceState(null, '', nextUrl);
      }
    },
    [],
  );

  const fetchUpcomingPage = useCallback(
    async (nextPage: number, opts?: { updateUrl?: boolean }) => {
      upcomingAbortRef.current?.abort();
      const controller = new AbortController();
      upcomingAbortRef.current = controller;
      const reqId = ++upcomingReqIdRef.current;

      setUpcomingLoading(true);
      setUpcomingErr(null);
      if (opts?.updateUrl !== false) {
        syncCalendarUrl({ upcomingPage: nextPage }, true);
      }
      try {
        const res = await fetch(`/api/calendar/upcoming?page=${nextPage}`, {
          signal: controller.signal,
        });
        const json = (await res.json()) as {
          items?: Anime[];
          hasNextPage?: boolean;
          currentPage?: number;
          totalPages?: number;
          error?: string;
        };
        if (reqId !== upcomingReqIdRef.current) return;
        if (!res.ok) {
          throw new Error(json.error || "Can't reach the anime service right now.");
        }
        const resolvedPage = json.currentPage ?? nextPage;
        setUpcomingItems(json.items ?? []);
        setUpcomingTotalPages(Math.max(1, json.totalPages ?? 1));
        setUpcomingPage(resolvedPage);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (reqId !== upcomingReqIdRef.current) return;
        setUpcomingErr(
          err instanceof Error ? err.message : "Can't reach the anime service right now.",
        );
      } finally {
        if (reqId === upcomingReqIdRef.current) {
          setUpcomingLoading(false);
        }
      }
    },
    [syncCalendarUrl],
  );

  useEffect(() => {
    return () => {
      upcomingAbortRef.current?.abort();
    };
  }, []);

  const upcomingGroups = useMemo(() => {
    const MONTHS = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];
    const sorted = [...upcomingItems].sort((a, b) => {
      const ay = a.startDate?.year ?? a.year;
      const by = b.startDate?.year ?? b.year;
      if (!ay && !by) return 0;
      if (!ay) return 1;
      if (!by) return -1;
      const am = a.startDate?.month ?? 13;
      const bm = b.startDate?.month ?? 13;
      const ad = a.startDate?.day ?? 32;
      const bd = b.startDate?.day ?? 32;
      return ay * 10000 + am * 100 + ad - (by * 10000 + bm * 100 + bd);
    });

    const groups = new Map<string, Anime[]>();
    for (const anime of sorted) {
      const y = anime.startDate?.year ?? anime.year;
      const m = anime.startDate?.month ?? null;
      const label = !y
        ? 'Date TBA'
        : m && m >= 1 && m <= 12
          ? `${MONTHS[m - 1]} ${y}`
          : `${y} (Month TBA)`;
      const list = groups.get(label) ?? [];
      list.push(anime);
      groups.set(label, list);
    }
    return Array.from(groups.entries());
  }, [upcomingItems]);

  const [followingOnly, setFollowingOnly] = useState(false);
  const [activeTab, setActiveTab] = useState<CalendarTabKey>(
    rawTab === 'birthdays' ? 'birthdays' : 'schedule',
  );

  // Sync tab & upcoming page on browser Back/Forward (popstate) and initial URL page > 1
  useEffect(() => {
    if (initialUrlUpcomingPage > 1) {
      const id = window.setTimeout(() => {
        void fetchUpcomingPage(initialUrlUpcomingPage, { updateUrl: false });
      }, 0);
      return () => window.clearTimeout(id);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      setActiveTab(tabParam === 'birthdays' ? 'birthdays' : 'schedule');
      const pageRaw = Number.parseInt(params.get('upcoming_page') || '1', 10);
      const targetPage = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
      void fetchUpcomingPage(targetPage, { updateUrl: false });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [fetchUpcomingPage]);

  // Support old links like /calendar?tab=upcoming by scrolling to the inline Upcoming section
  useEffect(() => {
    if (rawTab === 'upcoming') {
      const id = window.setTimeout(() => {
        document.getElementById('upcoming')?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
      return () => window.clearTimeout(id);
    }
  }, [rawTab]);

  const initialTodayYmd = useMemo(
    () =>
      getYmdInTz(
        new Date(simulatedNowMs ?? initialServerNowSec * 1000),
        userTz,
      ),
    [initialServerNowSec, userTz, simulatedNowMs],
  );
  const [selectedYmd, setSelectedYmd] = useState<string>(initialTodayYmd);

  const fetchScheduleRef = useRef<(() => Promise<void>) | null>(null);

  const fetchRollingSchedule = useCallback(async () => {
    const curSec = Math.floor(Date.now() / 1000);
    const startSec = curSec - 86400;
    const endSec = curSec + 7 * 86400;
    setScheduleLoading(true);
    setScheduleError(false);

    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15000);

    const retry = () => {
      void fetchScheduleRef.current?.();
    };

    const loaderToken = startTopLoader({
      id: 'calendar-schedule',
      slowAfterMs: 8000,
      timeoutMs: 15000,
      timeoutMessage: 'Schedule is taking too long to load.',
      onRetry: retry,
    });

    try {
      const res = await fetch(`/api/schedule?start=${startSec}&end=${endSec}`, {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { entries: AiringScheduleEntry[] };
      setScheduleEntries(json.entries ?? []);
      doneTopLoader(loaderToken);
    } catch (err) {
      console.error('[calendar] rolling schedule refresh failed:', err);
      setScheduleError(true);
      failTopLoader(
        timedOut
          ? 'Schedule timed out. Please try again.'
          : 'Could not refresh the schedule.',
        retry,
        loaderToken,
      );
    } finally {
      window.clearTimeout(timeoutId);
      setScheduleLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchScheduleRef.current = fetchRollingSchedule;
  }, [fetchRollingSchedule]);

  const handleMidnightRollover = useCallback(() => {
    const newTodayYmd = getYmdInTz(new Date(), userTz);
    setSelectedYmd(newTodayYmd);
    void fetchRollingSchedule();
  }, [userTz, fetchRollingSchedule]);

  const airingTimestamps = useMemo(
    () => scheduleEntries.map((e) => e.airingAt),
    [scheduleEntries],
  );

  const { nowMs, nowSec } = useRollingSchedule({
    initialServerNowSec,
    userTz,
    airingTimestamps,
    onMidnightRollover: handleMidnightRollover,
    simulatedNowMs,
  });

  // Rolling 7-day window starting TODAY
  const windowDays = useMemo(
    () => buildRollingWindowDays(nowMs, userTz),
    [nowMs, userTz],
  );

  const todayYmd = windowDays[0]?.ymd ?? initialTodayYmd;

  // Ensure selectedYmd stays within the 7-day window
  const activeDayMeta = useMemo(
    () => windowDays.find((d) => d.ymd === selectedYmd) ?? windowDays[0],
    [windowDays, selectedYmd],
  );

  const rangeLabel = useMemo(() => {
    if (windowDays.length < 7) return '';
    return `${windowDays[0].dateLabel} – ${windowDays[6].dateLabel}`;
  }, [windowDays]);

  const filteredEntries = useMemo(() => {
    if (!followingOnly) return scheduleEntries;
    return scheduleEntries.filter((item) => entries.has(item.media.id));
  }, [scheduleEntries, followingOnly, entries]);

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

  // Followed anime IDs & days that have followed shows
  const followedIds = useMemo(() => new Set(entries.keys()), [entries]);

  const followedYmds = useMemo(() => {
    const set = new Set<string>();
    for (const item of scheduleEntries) {
      if (!entries.has(item.media.id) || !item.airingAt) continue;
      set.add(getYmdInTz(new Date(item.airingAt * 1000), userTz));
    }
    return set;
  }, [scheduleEntries, entries, userTz]);

  const dayEntries = useMemo(
    () => (activeDayMeta ? entriesByYmd.get(activeDayMeta.ymd) ?? [] : []),
    [activeDayMeta, entriesByYmd],
  );
  const isSelectedToday = activeDayMeta?.ymd === todayYmd;
  const highlightedIndex = useMemo(
    () => findNextEpisodeIndex(dayEntries, nowSec, isSelectedToday),
    [dayEntries, nowSec, isSelectedToday],
  );

  const handleToggleFollowing = () => {
    if (!user) {
      openSignInPrompt();
      return;
    }
    setFollowingOnly((v) => !v);
  };

  return (
    <div className="space-y-5">
      {/* Scoped Calendar Header Block */}
      <div className="theme-anime">
        <CalendarHero />

        <CalendarTabs
          activeTab={activeTab}
          onTabChange={(nextTab) => {
            if (nextTab === activeTab) {
              doneTopLoader('calendar-tab');
              return;
            }
            pulseTopLoader('calendar-tab');
            setActiveTab(nextTab);
            syncCalendarUrl({ tab: nextTab }, true);
          }}
          followingOnly={followingOnly}
          onToggleFollowing={handleToggleFollowing}
        />
      </div>

      {activeTab === 'birthdays' ? (
        <BirthdaysView
          birthdays={initialBirthdays}
          followingOnly={followingOnly}
          initialNowMs={simulatedNowMs ?? initialServerNowSec * 1000}
        />
      ) : (
        <>
          {/* Estimated Schedule Card */}
          <section className="overflow-hidden rounded-2xl border border-border bg-[#0b0b12] shadow-2xl">
            {/* Header & Rolling 7-Day Strip */}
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

              {/* Title Row + Read-Only Rolling Range */}
              <div className="relative flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-heading flex items-center gap-2 text-xl font-bold tracking-wider uppercase sm:text-2xl">
                    <span className="bg-gradient-to-r from-white via-purple-100 to-fuchsia-300 bg-clip-text text-transparent">
                      ESTIMATED SCHEDULE
                    </span>
                    <span aria-hidden="true" className="text-base text-fuchsia-400">
                      ✦
                    </span>
                  </h2>
                  <LiveClock tz={userTz} initialMs={initialServerNowSec * 1000} />
                </div>

                <span className="font-heading text-xs font-bold tracking-wider text-purple-200/90 uppercase tabular-nums">
                  {rangeLabel}
                </span>
              </div>

              {/* Rolling 7-Day Selector Cards (TODAY + next 6 days) */}
              <div
                role="tablist"
                aria-label="Days of week"
                className="no-scrollbar relative mt-5 flex items-end gap-2.5 overflow-x-auto pt-2 pb-1 lg:grid lg:grid-cols-7 lg:overflow-visible lg:pb-0"
              >
                {windowDays.map((tile) => {
                  const active = tile.ymd === activeDayMeta?.ymd;
                  const count = (entriesByYmd.get(tile.ymd) ?? []).length;
                  const hasFollowed = followedYmds.has(tile.ymd);

                  return (
                    <button
                      key={tile.ymd}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => setSelectedYmd(tile.ymd)}
                      style={{
                        clipPath:
                          'polygon(0 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%)',
                      }}
                      className={cn(
                        'relative flex min-w-[112px] shrink-0 flex-col justify-between overflow-hidden px-3.5 text-left transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] lg:min-w-0 motion-reduce:transition-none',
                        active
                          ? 'min-h-[98px] -translate-y-0.5 bg-gradient-to-br from-[#8b5cf6] via-[#a855f7] to-[#d946ef] py-3 text-white shadow-[0_8px_30px_rgba(168,85,247,0.45)] motion-reduce:shadow-none'
                          : 'min-h-[88px] bg-[#14141f]/90 py-2.5 text-muted hover:bg-[#1a1a28]',
                      )}
                    >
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
                          {tile.isToday && (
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
                          {hasFollowed && !tile.isToday && (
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

            {/* Scrollable Timeline Body */}
            <ScheduleTimeline
              dayYmd={activeDayMeta?.ymd ?? todayYmd}
              dayFullLabel={`${activeDayMeta?.label ?? 'Today'}, ${activeDayMeta?.dateLabel ?? ''}`}
              kanji={activeDayMeta?.kanji ?? '日'}
              entries={dayEntries}
              highlightedIndex={highlightedIndex}
              isToday={isSelectedToday}
              nowSec={nowSec}
              followedIds={followedIds}
              followingOnly={followingOnly}
              loading={scheduleLoading}
              error={scheduleError}
              onRetry={() => void fetchRollingSchedule()}
              onClearFollowing={() => setFollowingOnly(false)}
            />
          </section>

          {/* Upcoming Anime Section directly below Estimated Schedule */}
          <section id="upcoming" className="space-y-4 pt-2">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-heading text-xl font-bold text-text sm:text-2xl">
                  Upcoming anime
                </h2>
                <p className="mt-0.5 text-xs text-muted sm:text-sm">
                  Announced titles coming soon, grouped by release month.
                </p>
              </div>
              <span className="font-mono text-xs text-muted tabular-nums">
                Page {upcomingPage}
              </span>
            </div>

            {upcomingLoading ? (
              <div
                aria-busy="true"
                aria-label="Loading upcoming anime"
                className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6"
              >
                {Array.from({ length: 12 }).map((_, idx) => (
                  <AnimeCardSkeleton key={idx} />
                ))}
              </div>
            ) : upcomingErr ? (
              <ErrorState
                title="Upcoming Anime"
                message={upcomingErr}
                onRetry={() => void fetchUpcomingPage(upcomingPage)}
              />
            ) : upcomingItems.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No upcoming anime found"
                message="Check back soon for newly announced seasonal releases."
              />
            ) : (
              <div className="space-y-6">
                {upcomingGroups.map(([monthLabel, items]) => (
                  <div key={monthLabel} className="space-y-3">
                    <div className="flex items-center justify-between border-b border-border/70 pb-1.5">
                      <h3 className="font-heading text-sm font-bold tracking-wide text-text sm:text-base">
                        {monthLabel}
                      </h3>
                      <span className="font-mono text-[11px] text-muted">
                        {items.length} {items.length === 1 ? 'title' : 'titles'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                      {items.map((anime, idx) => (
                        <AnimeCard key={anime.id} anime={anime} index={idx} compact />
                      ))}
                    </div>
                  </div>
                ))}

                <Paginator
                  mode="exact"
                  currentPage={upcomingPage}
                  totalPages={upcomingTotalPages}
                  hasNextPage={upcomingPage < upcomingTotalPages}
                  onPageChange={(nextPage) => {
                    if (upcomingLoading || nextPage === upcomingPage) return;
                    void fetchUpcomingPage(Math.max(1, nextPage));
                    document.getElementById('upcoming')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                />
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
