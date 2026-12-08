'use client';

import Image from 'next/image';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { Bell, Check, Plus, Star } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import {
  formatStartDateLabel,
  formatStartDateString,
  getAnimeTitle,
  getPosterUrl,
} from '@/lib/utils';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface AnimeCardProps {
  anime: Anime;
  index?: number;
  showQuickAdd?: boolean;
  rankBadge?: number;
  metaMode?: 'format' | 'genre';
  compact?: boolean;
}

function formatNextEpLabel(nextEpisode: Anime['nextEpisode']): string | null {
  if (!nextEpisode) return null;
  const diffSec = nextEpisode.airingAt - Math.floor(Date.now() / 1000);
  if (diffSec <= 0) return `EP ${nextEpisode.episode} · airing`;
  const days = Math.floor(diffSec / 86400);
  if (days >= 1) return `EP ${nextEpisode.episode} · in ${days}d`;
  const hours = Math.max(1, Math.floor(diffSec / 3600));
  return `EP ${nextEpisode.episode} · in ${hours}h`;
}

export function AnimeCard({
  anime,
  index = 0,
  showQuickAdd = true,
  rankBadge,
  metaMode = 'format',
  compact = false,
}: AnimeCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const { entries, follows, saveLibraryStatus, toggleFollow } = useLibrary();
  const entry = entries.get(anime.id);
  const isUpcoming = anime.rawStatus === 'NOT_YET_RELEASED' || anime.status === 'Not yet aired';
  const isFollowing = follows.has(anime.id);
  const startDateStr = formatStartDateString(anime.startDate);
  const releaseLabel = isUpcoming ? formatStartDateLabel(startDateStr) : null;
  const title = getAnimeTitle(anime);
  const poster = getPosterUrl(anime);
  const nextEpLabel = formatNextEpLabel(anime.nextEpisode);

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: Math.min(index * 0.03, 0.25) }}
      whileHover={prefersReducedMotion ? undefined : { y: -4 }}
      className="group relative"
    >
      <Link
        href={`/anime/${anime.id}`}
        className="block rounded-[14px] focus-visible:outline-2 focus-visible:outline-accent"
      >
        <div className="relative aspect-[2/3] w-full overflow-hidden rounded-[14px] border border-border bg-card transition-all duration-200 group-hover:border-accent/60 group-hover:ring-2 group-hover:ring-accent/35">
          {poster ? (
            <Image
              src={poster}
              alt={title}
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 18vw"
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-muted">No poster</div>
          )}

          {/* Top-left rank badge (#1-#6) or score pill */}
          {typeof rankBadge === 'number' ? (
            <div className="absolute top-2.5 left-2.5 inline-flex items-center rounded-lg bg-bg/90 px-2.5 py-1 text-[11px] font-bold text-text backdrop-blur-md tabular-nums">
              #{rankBadge}
            </div>
          ) : (
            typeof anime.score === 'number' &&
            anime.score > 0 && (
              <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-bg/85 px-2.5 py-1 text-[11px] font-semibold text-text backdrop-blur-md tabular-nums">
                <Star className="h-3 w-3 fill-status-plan text-status-plan" aria-hidden="true" />
                {anime.score.toFixed(1)}
              </div>
            )
          )}

          {/* Top-right library status, Follow button (for upcoming), or hover/focus Quick Add "+" */}
          {entry ? (
            <div className="absolute top-2.5 right-2.5">
              <StatusBadge status={entry.status} className="backdrop-blur-md" />
            </div>
          ) : isUpcoming ? (
            <button
              type="button"
              aria-label={isFollowing ? `Unfollow ${title}` : `Follow ${title} for release alerts`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void toggleFollow(anime.id, {
                  mal_id: anime.malId ?? null,
                  title,
                  image_url: poster || null,
                  format: anime.format ?? null,
                  episodes_total: anime.episodes ?? null,
                  duration_minutes: anime.duration ?? null,
                  score: anime.score ?? null,
                  genres: anime.genres ?? [],
                  airing_status: anime.status ?? 'Not yet aired',
                  start_date: startDateStr,
                });
              }}
              className={
                isFollowing
                  ? 'absolute top-2 right-2 z-10 inline-flex min-h-8 items-center gap-1 rounded-full border border-accent bg-accent-tint px-2.5 text-[11px] font-semibold text-accent backdrop-blur-md cursor-pointer'
                  : 'absolute top-2 right-2 z-10 inline-flex min-h-8 items-center gap-1 rounded-full border border-white/15 bg-bg/85 px-2.5 text-[11px] font-semibold text-text backdrop-blur-md transition-colors hover:border-accent hover:text-accent cursor-pointer'
              }
            >
              {isFollowing ? (
                <Check className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Bell className="h-3 w-3" aria-hidden="true" />
              )}
              <span>{isFollowing ? 'Following' : 'Follow'}</span>
            </button>
          ) : (
            showQuickAdd && (
              <button
                type="button"
                aria-label={`Quick add ${title} to library`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  void saveLibraryStatus(anime.id, 'plan_to_watch', {
                    mal_id: anime.malId ?? null,
                    title,
                    image_url: poster || null,
                    format: anime.format ?? null,
                    episodes_total: anime.episodes ?? null,
                    duration_minutes: anime.duration ?? null,
                    score: anime.score ?? null,
                    genres: anime.genres ?? [],
                    airing_status: anime.status ?? null,
                  });
                }}
                className="absolute top-2 right-2 z-10 flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-white/15 bg-bg/85 text-text backdrop-blur-md transition-opacity duration-150 hover:border-accent hover:text-accent focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100 cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            )
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-bg/90 via-bg/30 to-transparent" />
        </div>

        <div className="mt-2 space-y-0.5 px-0.5">
          <h3
            className={
              compact
                ? 'line-clamp-2 text-[13px] font-medium leading-snug text-text transition-colors group-hover:text-accent'
                : 'line-clamp-2 text-sm font-medium leading-snug text-text transition-colors group-hover:text-accent'
            }
          >
            {title}
          </h3>
          <p className={compact ? 'text-[11px] text-muted tabular-nums' : 'text-xs text-muted tabular-nums'}>
            {metaMode === 'genre'
              ? anime.genres[0] || anime.format || 'Anime'
              : anime.format || 'TV'}
            {anime.episodes ? ` · ${anime.episodes} eps` : ''}
          </p>
          {nextEpLabel ? (
            <p className="text-[11px] font-medium text-accent tabular-nums">{nextEpLabel}</p>
          ) : releaseLabel ? (
            <p className="text-[11px] font-medium text-accent tabular-nums">
              {releaseLabel === 'TBA' ? 'Release: TBA' : `Releases ${releaseLabel}`}
            </p>
          ) : null}
        </div>
      </Link>
    </motion.div>
  );
}

export { AnimeCard as PosterCard };
