'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { Bell, Check, Star } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import type { AnimeSnapshot } from '@/lib/actions/snapshot';
import {
  formatStartDateLabel,
  formatStartDateString,
  getAnimeSynopsis,
  getAnimeTitle,
  getPosterUrl,
  cn,
} from '@/lib/utils';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AddToListMenu } from '@/components/anime/AddToListMenu';

interface AnimeCardProps {
  anime: Anime;
  index?: number;
  rankBadge?: number;
  metaMode?: 'format' | 'genre';
  compact?: boolean;
  footerSlot?: ReactNode;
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
  rankBadge,
  metaMode = 'format',
  compact = false,
  footerSlot,
}: AnimeCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const { entries, follows, toggleFollow } = useLibrary();
  const [menuOpen, setMenuOpen] = useState(false);
  const [touchRevealed, setTouchRevealed] = useState(false);
  const [imgError, setImgError] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!touchRevealed) return;
    const onOutside = (e: MouseEvent | TouchEvent) => {
      if (!cardRef.current?.contains(e.target as Node)) {
        setTouchRevealed(false);
      }
    };
    document.addEventListener('touchstart', onOutside);
    document.addEventListener('mousedown', onOutside);
    return () => {
      document.removeEventListener('touchstart', onOutside);
      document.removeEventListener('mousedown', onOutside);
    };
  }, [touchRevealed]);

  const entry = entries.get(anime.id);
  const airingStatus = anime.rawStatus ?? anime.status;
  const isUpcoming = anime.rawStatus === 'NOT_YET_RELEASED' || anime.status === 'Not yet aired';
  const isFollowing = follows.has(anime.id);
  const startDateStr = formatStartDateString(anime.startDate);
  const releaseLabel = isUpcoming ? formatStartDateLabel(startDateStr) : null;
  const title = getAnimeTitle(anime);
  const poster = getPosterUrl(anime);
  const nextEpLabel = formatNextEpLabel(anime.nextEpisode);

  const snapshot: Partial<AnimeSnapshot> = {
    mal_id: anime.malId ?? null,
    title,
    image_url: poster || null,
    format: anime.format ?? null,
    episodes_total: anime.episodes ?? null,
    duration_minutes: anime.duration ?? null,
    score: anime.score ?? null,
    genres: anime.genres ?? [],
    airing_status: anime.status ?? null,
  };

  const overlayMeta = [
    anime.format || 'TV',
    anime.episodes ? `${anime.episodes} eps` : null,
    anime.year ? String(anime.year) : null,
  ]
    .filter(Boolean)
    .join(' • ');

  const overlayGenres = (anime.genres ?? []).slice(0, 3);
  const overlaySynopsis = getAnimeSynopsis(anime);
  const overlayActive = menuOpen || touchRevealed;

  return (
    <motion.div
      ref={cardRef}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: Math.min(index * 0.03, 0.25) }}
      whileHover={prefersReducedMotion ? undefined : { y: -4 }}
      className="group relative flex flex-col"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-[14px] border border-border bg-card transition-all duration-200 group-hover:border-accent/60 group-hover:ring-2 group-hover:ring-accent/35">
        <Link
          href={`/anime/${anime.id}`}
          onClick={(e) => {
            if (
              typeof window !== 'undefined' &&
              window.matchMedia('(hover: none)').matches &&
              !touchRevealed
            ) {
              e.preventDefault();
              setTouchRevealed(true);
            }
          }}
          className="relative block h-full w-full focus-visible:outline-2 focus-visible:outline-accent"
        >
          {poster && !imgError ? (
            <Image
              src={poster}
              alt={title}
              fill
              unoptimized
              priority={index < 4}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 18vw"
              onError={() => setImgError(true)}
              className={cn(
                'object-cover transition-transform duration-200 group-hover:scale-105',
                overlayActive && 'scale-105',
              )}
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-elevated text-xs text-muted">
              No poster
            </div>
          )}

          {/* Top-left rank badge or score pill (hidden when overlay is active) */}
          <div
            className={cn(
              'transition-opacity duration-200 group-hover:opacity-0',
              overlayActive && 'opacity-0',
            )}
          >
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
          </div>

          {/* Top-right library status or Follow button (hidden when overlay is active) */}
          <div
            className={cn(
              'transition-opacity duration-200 group-hover:opacity-0',
              overlayActive && 'opacity-0',
            )}
          >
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
                    ...snapshot,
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
            ) : null}
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-bg/90 via-bg/30 to-transparent" />

          {/* Unified Hover / Touch Overlay */}
          <div
            className={cn(
              'absolute inset-0 z-20 flex flex-col justify-between bg-bg/88 p-3 backdrop-blur-[2px] transition-opacity duration-200',
              overlayActive
                ? 'pointer-events-auto opacity-100'
                : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100',
            )}
          >
            <div className="space-y-1.5 overflow-hidden">
              <p className="font-heading line-clamp-2 text-xs font-semibold leading-snug text-text sm:text-[13px]">
                {title}
              </p>
              {overlayMeta && (
                <p className="truncate text-[11px] font-medium text-accent tabular-nums">
                  {overlayMeta}
                </p>
              )}
              {overlayGenres.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {overlayGenres.map((genre) => (
                    <span
                      key={genre}
                      className="rounded-md border border-white/10 bg-elevated/90 px-1.5 py-0.5 text-[10px] font-medium text-text/90"
                    >
                      {genre}
                    </span>
                  ))}
                </div>
              )}
              <p className="line-clamp-3 pt-0.5 text-[11px] leading-relaxed text-muted">
                {overlaySynopsis}
              </p>
            </div>

            <div className="pt-2">
              <AddToListMenu
                anilistId={anime.id}
                airingStatus={airingStatus}
                snapshot={snapshot}
                variant="card"
                onOpenChange={setMenuOpen}
              />
            </div>
          </div>
        </Link>
      </div>

      {/* Persistent title + metadata below poster */}
      <Link
        href={`/anime/${anime.id}`}
        className="mt-2 block space-y-0.5 px-0.5 focus-visible:outline-2 focus-visible:outline-accent"
      >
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
      </Link>

      {footerSlot}
    </motion.div>
  );
}
