'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, Radio } from 'lucide-react';
import type { AiringScheduleEntry, Anime } from '@/lib/anilist/types';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionError } from '@/components/ui/SectionError';
import { Tabs } from '@/components/ui/Tabs';
import { cn, getAnimeTitle } from '@/lib/utils';
import { useRollingSchedule } from '@/hooks/useRollingSchedule';
import {
  buildRollingWindowDays,
  findNextEpisodeIndex,
  formatLiveClock,
  formatTime24,
  getYmdInTz,
} from './scheduleUtils';
import { ScheduleTimeline, type TimelineEntry } from './ScheduleTimeline';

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
  upcomingError = false,
  simulatedNowMs,
}: {
  initialServerNowSec: number;
  initialEntries: AiringScheduleEntry[];
  initialUpcoming?: Anime[];
  upcomingError?: boolean;
  simulatedNowMs?: number;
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

  const [scheduleEntries, setScheduleEntries] =
    useState<AiringScheduleEntry[]>(initialEntries);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState(false);

  const [followingOnly, setFollowingOnly] = useState(false);
  const [activeTab, setActiveTab] = useState<'schedule' | 'upcoming'>('schedule');

  const initialTodayYmd = useMemo(
    () =>
      getYmdInTz(
        new Date(simulatedNowMs ?? initialServerNowSec * 1000),
        userTz,
      ),
    [initialServerNowSec, userTz, simulatedNowMs],
  );
  const [selectedYmd, setSelectedYmd] = useState<string>(initialTodayYmd);

  const fetchRollingSchedule = useCallback(async () => {
    const curSec = Math.floor(Date.now() / 1000);
    const startSec = curSec - 86400;
    const endSec = curSec + 7 * 86400;
    setScheduleLoading(true);
    setScheduleError(false);
    try {
      const res = await fetch(`/api/schedule?start=${startSec}&end=${endSec}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { entries: AiringScheduleEntry[] };
      setScheduleEntries(json.entries ?? []);
    } catch (err) {
      console.error('[calendar] rolling schedule refresh failed:', err);
      setScheduleError(true);
    } finally {
      setScheduleLoading(false);
    }
  }, []);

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

  // Nearest upcoming airing show banner ("Up next in x min")
  const upNext = useMemo(() => {
    const future = scheduleEntries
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
  }, [scheduleEntries, nowSec]);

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
                  <h1 className="font-heading flex items-center gap-2 text-xl font-bold tracking-wider uppercase sm:text-2xl">
                    <span className="bg-gradient-to-r from-white via-purple-100 to-fuchsia-300 bg-clip-text text-transparent">
                      ESTIMATED SCHEDULE
                    </span>
                    <span aria-hidden="true" className="text-base text-fuchsia-400">
                      ✦
                    </span>
                  </h1>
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
                className="no-scrollbar relative mt-5 flex items-end gap-2.5 overflow-x-auto pt-2 pb-1 sm:grid sm:grid-cols-7 sm:overflow-visible sm:pb-0"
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
                        'relative flex min-w-[112px] shrink-0 flex-col justify-between overflow-hidden px-3.5 text-left transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] sm:min-w-0 motion-reduce:transition-none',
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
        </>
      )}
    </div>
  );
}
