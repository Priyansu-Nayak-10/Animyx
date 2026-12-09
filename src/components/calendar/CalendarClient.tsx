'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { CalendarDays, Radio, Star } from 'lucide-react';
import type { AiringScheduleEntry, Anime } from '@/lib/anilist/types';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { AddToListMenu } from '@/components/anime/AddToListMenu';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionError } from '@/components/ui/SectionError';
import { Tabs } from '@/components/ui/Tabs';
import { cn, getAnimeTitle, getPosterUrl } from '@/lib/utils';

export type ScheduleDay =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

type TimeBucket = 'Morning' | 'Evening' | 'Night';

const TIME_BUCKETS: TimeBucket[] = ['Morning', 'Evening', 'Night'];

const DAYS: Array<{ key: ScheduleDay; short: string; label: string }> = [
  { key: 'monday', short: 'Mon', label: 'Monday' },
  { key: 'tuesday', short: 'Tue', label: 'Tuesday' },
  { key: 'wednesday', short: 'Wed', label: 'Wednesday' },
  { key: 'thursday', short: 'Thu', label: 'Thursday' },
  { key: 'friday', short: 'Fri', label: 'Friday' },
  { key: 'saturday', short: 'Sat', label: 'Saturday' },
  { key: 'sunday', short: 'Sun', label: 'Sunday' },
];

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

function getBucketForHour(hour: number): TimeBucket {
  if (hour >= 5 && hour < 12) return 'Morning';
  if (hour >= 12 && hour < 20) return 'Evening';
  return 'Night';
}

function formatAiringLocal(
  airingAt: number | null | undefined,
  userTz: string,
): { dayKey: ScheduleDay; localTime: string; bucket: TimeBucket; sortKey: number } | null {
  if (!airingAt || airingAt <= 0) return null;
  const date = new Date(airingAt * 1000);
  const dayKey = getDayKeyForDate(date, userTz);
  try {
    const localTime = new Intl.DateTimeFormat(undefined, {
      timeZone: userTz,
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
    const hourStr = new Intl.DateTimeFormat('en-US', {
      timeZone: userTz,
      hour: 'numeric',
      hour12: false,
    }).format(date);
    const hour = Number.parseInt(hourStr, 10) || 0;
    return { dayKey, localTime, bucket: getBucketForHour(hour), sortKey: airingAt };
  } catch {
    return {
      dayKey,
      localTime: `${date.toISOString().slice(11, 16)} UTC`,
      bucket: getBucketForHour(date.getUTCHours()),
      sortKey: airingAt,
    };
  }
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

  const [selectedDay, setSelectedDay] = useState<ScheduleDay>(initialDay);
  const [followingOnly, setFollowingOnly] = useState(false);
  const [activeTab, setActiveTab] = useState<'schedule' | 'upcoming'>('schedule');

  // Build day tiles for the 7-day window starting today
  const dayTiles = useMemo(() => {
    const now = new Date();
    const tiles: Array<{ key: ScheduleDay; short: string; dateLabel: string }> = [];
    const seen = new Set<ScheduleDay>();
    for (let offset = 0; offset < 7; offset++) {
      const d = new Date(now.getTime() + offset * 86400 * 1000);
      const key = getDayKeyForDate(d, userTz);
      if (seen.has(key)) continue;
      seen.add(key);
      const meta = DAYS.find((x) => x.key === key) ?? DAYS[0];
      let dateLabel = '';
      try {
        dateLabel = new Intl.DateTimeFormat(undefined, {
          timeZone: userTz,
          month: 'short',
          day: 'numeric',
        }).format(d);
      } catch {
        dateLabel = d.toISOString().slice(5, 10);
      }
      tiles.push({ key, short: meta.short, dateLabel });
    }
    return tiles;
  }, [userTz]);

  // Days that have followed shows
  const followedDays = useMemo(() => {
    const set = new Set<ScheduleDay>();
    for (const item of initialEntries) {
      if (!entries.has(item.media.id)) continue;
      const converted = formatAiringLocal(item.airingAt, userTz);
      if (converted) set.add(converted.dayKey);
    }
    return set;
  }, [initialEntries, entries, userTz]);

  const [nowSec] = useState(() => Math.floor(Date.now() / 1000));

  // Nearest upcoming airing show banner ("Up next in x min")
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

  const filtered = useMemo(() => {
    if (!followingOnly) return initialEntries;
    return initialEntries.filter((item) => entries.has(item.media.id));
  }, [initialEntries, followingOnly, entries]);

  const { grouped, unknownTime } = useMemo(() => {
    const buckets: Record<TimeBucket, Array<{ anime: Anime; episode: number; localTime: string; sortKey: number }>> = {
      Morning: [],
      Evening: [],
      Night: [],
    };
    const unknown: Array<{ anime: Anime; episode: number }> = [];
    const seenKnown = new Set<string>();
    const seenUnknown = new Set<number>();

    for (const item of filtered) {
      const converted = formatAiringLocal(item.airingAt, userTz);
      if (!converted) {
        if (!seenUnknown.has(item.media.id)) {
          seenUnknown.add(item.media.id);
          unknown.push({ anime: item.media, episode: item.episode });
        }
        continue;
      }
      if (converted.dayKey !== selectedDay) continue;
      const dedupeKey = `${item.media.id}:${item.episode}`;
      if (seenKnown.has(dedupeKey)) continue;
      seenKnown.add(dedupeKey);
      buckets[converted.bucket].push({
        anime: item.media,
        episode: item.episode,
        localTime: converted.localTime,
        sortKey: converted.sortKey,
      });
    }

    for (const b of TIME_BUCKETS) {
      buckets[b].sort((a, c) => a.sortKey - c.sortKey);
    }
    return { grouped: buckets, unknownTime: unknown };
  }, [filtered, selectedDay, userTz]);

  const hasAnyScheduled = TIME_BUCKETS.some((b) => grouped[b].length > 0);

  const handleToggleFollowing = () => {
    if (!user) {
      openSignInPrompt();
      return;
    }
    setFollowingOnly((v) => !v);
  };

  const renderEntryCard = (anime: Anime, episode: number, timeLabel: string) => {
    const title = getAnimeTitle(anime);
    const poster = getPosterUrl(anime);
    const isFollowed = entries.has(anime.id);

    return (
      <div
        key={`${anime.id}-${episode}`}
        className={cn(
          'flex flex-col justify-between gap-3 rounded-2xl border bg-card p-3.5 transition-colors sm:flex-row sm:items-center',
          isFollowed ? 'border-accent/60 ring-1 ring-accent/25' : 'border-border',
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <span className="w-14 shrink-0 text-xs font-semibold text-accent tabular-nums">
            {timeLabel}
          </span>

          <Link
            href={`/anime/${anime.id}`}
            className="relative h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-elevated"
          >
            {poster ? (
              <Image src={poster} alt={title} fill sizes="40px" unoptimized className="object-cover" />
            ) : (
              <div className="accent-gradient h-full w-full opacity-60" />
            )}
          </Link>

          <div className="min-w-0 flex-1 space-y-0.5">
            <Link
              href={`/anime/${anime.id}`}
              className="block truncate text-sm font-semibold text-text hover:text-accent"
            >
              {title}
            </Link>

            <div className="flex flex-wrap items-center gap-2 text-xs text-muted tabular-nums">
              <span>Ep {episode}</span>
              {anime.score && (
                <span className="inline-flex items-center gap-0.5 text-status-plan">
                  · <Star className="h-3 w-3 fill-status-plan" aria-hidden="true" />
                  {anime.score.toFixed(1)}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <AddToListMenu
            anilistId={anime.id}
            airingStatus={anime.rawStatus ?? anime.status}
            snapshot={{
              mal_id: anime.malId ?? null,
              title,
              image_url: anime.image || null,
              format: anime.format ?? null,
              episodes_total: anime.episodes ?? null,
              duration_minutes: anime.duration ?? null,
              score: anime.score ?? null,
              genres: anime.genres ?? [],
              airing_status: anime.status ?? null,
            }}
            variant="secondary"
          />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text">Airing Calendar</h1>
          <p className="text-sm text-muted">
            Times shown in <span className="text-text">{userTz}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
            <>
              <button
                type="button"
                onClick={() => setSelectedDay(todayKey)}
                className="min-h-11 rounded-xl border border-border bg-elevated px-3.5 text-xs font-medium text-text hover:border-accent/50 cursor-pointer"
              >
                Today
              </button>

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
            </>
          )}
        </div>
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

      {/* Day Tiles (weekday + date + followed dot) */}
      <div role="tablist" aria-label="Days of week" className="flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-7 sm:overflow-visible sm:pb-0">
        {dayTiles.map((tile) => {
          const active = tile.key === selectedDay;
          const hasFollowed = followedDays.has(tile.key);
          return (
            <button
              key={tile.key}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setSelectedDay(tile.key)}
              className={cn(
                'relative flex min-h-14 min-w-[76px] shrink-0 flex-col items-center justify-center rounded-xl border px-2 py-2 text-xs transition-colors cursor-pointer sm:min-w-0',
                active
                  ? 'accent-gradient border-transparent text-white shadow-md'
                  : 'border-border bg-surface text-muted hover:text-text',
              )}
            >
              <span className="font-semibold">{tile.short}</span>
              <span className={cn('text-[11px]', active ? 'text-white/85' : 'text-muted')}>
                {tile.dateLabel}
              </span>
              {hasFollowed && (
                <span
                  aria-label="Contains followed anime"
                  className={cn(
                    'mt-1 h-1.5 w-1.5 rounded-full',
                    active ? 'bg-white' : 'bg-accent',
                  )}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Schedule Content grouped by Morning / Afternoon / Evening / Night */}
      {!hasAnyScheduled && unknownTime.length === 0 ? (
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
        <div className="space-y-8">
          {TIME_BUCKETS.map((bucket) => {
            const list = grouped[bucket];
            if (list.length === 0) return null;
            return (
              <section key={bucket} className="space-y-3">
                <h2 className="font-heading text-sm font-semibold uppercase tracking-wider text-muted">
                  {bucket}
                </h2>
                <div className="space-y-2.5">
                  {list.map(({ anime, episode, localTime }) =>
                    renderEntryCard(anime, episode, localTime),
                  )}
                </div>
              </section>
            );
          })}

          {unknownTime.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-heading text-sm font-semibold uppercase tracking-wider text-muted">
                Unknown time
              </h2>
              <div className="space-y-2.5">
                {unknownTime.map(({ anime, episode }) =>
                  renderEntryCard(anime, episode, 'Unknown time'),
                )}
              </div>
            </section>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
}
