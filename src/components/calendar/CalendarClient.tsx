'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Bookmark, CalendarDays, Check, Clock, Star } from 'lucide-react';
import type { AiringScheduleEntry, Anime } from '@/lib/anilist/types';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { AddToListMenu } from '@/components/anime/AddToListMenu';
import { cn, getAnimeTitle, getPosterUrl } from '@/lib/utils';

export type ScheduleDay =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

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

function formatAiringLocal(
  airingAt: number | null | undefined,
  userTz: string,
): { dayKey: ScheduleDay; localTime: string; sortKey: number } | null {
  if (!airingAt || airingAt <= 0) return null;
  const date = new Date(airingAt * 1000);
  const dayKey = getDayKeyForDate(date, userTz);
  try {
    const localTime = new Intl.DateTimeFormat(undefined, {
      timeZone: userTz,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
    return { dayKey, localTime, sortKey: airingAt };
  } catch {
    return { dayKey, localTime: date.toISOString().slice(11, 16) + ' UTC', sortKey: airingAt };
  }
}

export function CalendarClient({
  initialDay,
  initialEntries,
}: {
  initialDay: ScheduleDay;
  initialEntries: AiringScheduleEntry[];
}) {
  const { user, entries, wishlist, profileTimezone, toggleWishlist, openSignInPrompt } = useLibrary();

  const browserTz = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', []);
  const userTz = profileTimezone || browserTz;
  const todayKey = useMemo(() => getDayKeyForDate(new Date(), userTz), [userTz]);

  const [selectedDay, setSelectedDay] = useState<ScheduleDay>(initialDay);
  const [followingOnly, setFollowingOnly] = useState(false);

  const todayFormatted = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(undefined, {
        timeZone: userTz,
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }).format(new Date());
    } catch {
      return new Date().toDateString();
    }
  }, [userTz]);

  const filtered = useMemo(() => {
    if (!followingOnly) return initialEntries;
    return initialEntries.filter(
      (item) => entries.has(item.media.id) || wishlist.has(item.media.id),
    );
  }, [initialEntries, followingOnly, entries, wishlist]);

  const { scheduled, unknownTime } = useMemo(() => {
    const known: Array<{ anime: Anime; episode: number; localTime: string; sortKey: number }> = [];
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
      known.push({
        anime: item.media,
        episode: item.episode,
        localTime: converted.localTime,
        sortKey: converted.sortKey,
      });
    }

    known.sort((a, b) => a.sortKey - b.sortKey);
    return { scheduled: known, unknownTime: unknown };
  }, [filtered, selectedDay, userTz]);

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
    const isFollowed = entries.has(anime.id) || wishlist.has(anime.id);
    const inWish = wishlist.has(anime.id);

    return (
      <div
        key={`${anime.id}-${episode}`}
        className={cn(
          'flex flex-col justify-between gap-3 rounded-2xl border bg-[#14141C] p-4 transition-colors',
          isFollowed ? 'border-[#A78BFA]/70 ring-1 ring-[#A78BFA]/30' : 'border-[#2A2A38]',
        )}
      >
        <div className="flex gap-3.5">
          <Link
            href={`/anime/${anime.id}`}
            className="relative h-24 w-16 shrink-0 overflow-hidden rounded-xl bg-[#1C1C27]"
          >
            {poster && <Image src={poster} alt={title} fill sizes="64px" className="object-cover" />}
          </Link>

          <div className="min-w-0 flex-1 space-y-1.5">
            <Link
              href={`/anime/${anime.id}`}
              className="line-clamp-2 text-sm font-semibold text-[#F2F2F7] hover:text-[#A78BFA]"
            >
              {title}
            </Link>

            <div className="flex flex-wrap items-center gap-2 text-xs text-[#9A9AB0] tabular-nums">
              <span className="inline-flex items-center gap-1 text-[#A78BFA]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {timeLabel}
              </span>
              <span>• Ep {episode}</span>
              {anime.score && (
                <span className="inline-flex items-center gap-0.5 text-[#FBBF24]">
                  <Star className="h-3 w-3 fill-[#FBBF24]" aria-hidden="true" />
                  {anime.score.toFixed(1)}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2A2A38] pt-3">
          <AddToListMenu anilistId={anime.id} variant="secondary" />
          <button
            type="button"
            aria-label={inWish ? `Remove ${title} from wishlist` : `Add ${title} to wishlist`}
            onClick={() =>
              void toggleWishlist(anime.id, {
                mal_id: anime.malId ?? null,
                title,
                image_url: poster || null,
                format: anime.format ?? null,
                episodes_total: anime.episodes ?? null,
                duration_minutes: anime.duration ?? null,
                score: anime.score ?? null,
                genres: anime.genres ?? [],
                airing_status: anime.status ?? null,
              })
            }
            className={cn(
              'flex min-h-11 min-w-11 items-center justify-center rounded-xl border cursor-pointer',
              inWish
                ? 'border-[#A78BFA]/60 bg-[#7C3AED]/15 text-[#A78BFA]'
                : 'border-[#2A2A38] bg-[#1C1C27] text-[#9A9AB0] hover:text-[#F2F2F7]',
            )}
          >
            {inWish ? <Check className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#F2F2F7]">Airing Calendar</h1>
          <p className="text-sm text-[#9A9AB0]">
            {todayFormatted} • Times shown in <span className="text-[#F2F2F7]">{userTz}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSelectedDay(todayKey)}
            className="min-h-11 rounded-xl border border-[#2A2A38] bg-[#1C1C27] px-3.5 text-xs font-medium text-[#F2F2F7] hover:border-[#A78BFA]/50 cursor-pointer"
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
                : 'border-[#2A2A38] bg-[#14141C] text-[#9A9AB0] hover:text-[#F2F2F7]',
            )}
          >
            Following only
          </button>
        </div>
      </div>

      {/* Day Tabs */}
      <div role="tablist" aria-label="Days of week" className="flex gap-2 overflow-x-auto pb-1">
        {DAYS.map((d) => {
          const active = d.key === selectedDay;
          return (
            <button
              key={d.key}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setSelectedDay(d.key)}
              className={cn(
                'min-h-11 shrink-0 rounded-xl border px-4 text-xs font-semibold transition-colors cursor-pointer',
                active
                  ? 'accent-gradient border-transparent text-white shadow-md'
                  : 'border-[#2A2A38] bg-[#14141C] text-[#9A9AB0] hover:text-[#F2F2F7]',
              )}
            >
              <span className="sm:hidden">{d.short}</span>
              <span className="hidden sm:inline">{d.label}</span>
            </button>
          );
        })}
      </div>

      {/* Schedule Content */}
      {scheduled.length === 0 && unknownTime.length === 0 ? (
        <div className="flex min-h-[38vh] flex-col items-center justify-center rounded-2xl border border-dashed border-[#2A2A38] bg-[#14141C] p-8 text-center">
          <CalendarDays className="mb-3 h-8 w-8 text-[#9A9AB0]" aria-hidden="true" />
          <h2 className="font-heading text-lg font-semibold text-[#F2F2F7]">No scheduled anime</h2>
          <p className="mt-1 text-sm text-[#9A9AB0]">
            {followingOnly
              ? 'None of your followed anime air on this day.'
              : 'No airing broadcasts found for this day.'}
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {scheduled.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {scheduled.map(({ anime, episode, localTime }) =>
                renderEntryCard(anime, episode, localTime),
              )}
            </div>
          )}

          {unknownTime.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-heading text-sm font-semibold text-[#9A9AB0] uppercase tracking-wider">
                Unknown time
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {unknownTime.map(({ anime, episode }) =>
                  renderEntryCard(anime, episode, 'Unknown time'),
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
