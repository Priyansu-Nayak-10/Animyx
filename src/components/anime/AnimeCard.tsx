'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Bell, Edit3, Trash2 } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import type { AnimeSnapshot } from '@/lib/actions/snapshot';
import {
  cn,
  formatStartDateLabel,
  formatStartDateString,
  getAnimeSynopsis,
  getAnimeTitle,
  getPosterUrl,
} from '@/lib/utils';
import { useLibrary, type LibraryEntry } from '@/components/providers/LibraryProvider';
import { AddToListMenu } from '@/components/anime/AddToListMenu';
import { useDubStatus } from '@/lib/dubs/useDubStatus';
import {
  DUB_WATCH_META,
  formatNextEpCountdown,
  getFallbackGradient,
  STATUS_META,
  type DubWatchLabel,
} from '@/components/library/libraryUtils';

export type AnimeCardVariant = 'library' | 'browse' | 'upcoming';

interface AnimeCardProps {
  anime: Anime;
  variant?: AnimeCardVariant;
  entry?: LibraryEntry;
  index?: number;
  rankBadge?: number;
  metaMode?: 'format' | 'genre';
  compact?: boolean;
  nowSec?: number | null;
  animateEntrance?: boolean;
  onEdit?: (entry: LibraryEntry) => void;
  dubWatchLabel?: DubWatchLabel;
  onRemoveDubWatch?: () => void;
  footerSlot?: ReactNode;
}

export function AnimeCard({
  anime,
  variant,
  entry: entryProp,
  index = 0,
  rankBadge,
  metaMode = 'format',
  compact = false,
  nowSec: nowSecProp,
  animateEntrance = false,
  onEdit,
  dubWatchLabel,
  onRemoveDubWatch,
  footerSlot,
}: AnimeCardProps) {
  const { entries, follows, toggleFollow } = useLibrary();
  const [menuOpen, setMenuOpen] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [localNowSec, setLocalNowSec] = useState<number | null>(null);

  useEffect(() => {
    if (nowSecProp !== undefined) return;
    const id = window.setTimeout(() => setLocalNowSec(Math.floor(Date.now() / 1000)), 0);
    return () => window.clearTimeout(id);
  }, [nowSecProp]);

  const nowSec = nowSecProp !== undefined ? nowSecProp : localNowSec;
  const dubStatus = useDubStatus(anime.malId);
  const entry = entryProp ?? entries.get(anime.id);
  const isUpcoming =
    variant === 'upcoming' ||
    anime.rawStatus === 'NOT_YET_RELEASED' ||
    anime.status === 'Not yet aired';
  const hasReleasedEpisode = (() => {
    if (isUpcoming) return false;
    if (anime.rawStatus === 'FINISHED' || anime.status === 'Finished') return true;
    if (anime.rawStatus === 'RELEASING' || anime.status === 'Airing') {
      if (anime.nextEpisode) {
        if (anime.nextEpisode.episode > 1) return true;
        if (nowSec !== null && anime.nextEpisode.airingAt <= nowSec) return true;
        return false;
      }
      return true;
    }
    return anime.rawStatus !== 'NOT_YET_RELEASED' && anime.status !== 'Not yet aired';
  })();
  const hasDub = dubStatus === 'full' || dubStatus === 'partial';
  const resolvedVariant: AnimeCardVariant =
    variant ?? (entry ? 'library' : isUpcoming ? 'upcoming' : 'browse');

  const airingStatus = anime.rawStatus ?? anime.status;
  const isFollowing = follows.has(anime.id);
  const startDateStr = formatStartDateString(anime.startDate);
  const releaseLabel = isUpcoming ? formatStartDateLabel(startDateStr) : null;
  const title = getAnimeTitle(anime);
  const poster = getPosterUrl(anime);
  const [gradA, gradB, gradC] = getFallbackGradient(title);
  const initial = title.trim().slice(0, 1).toUpperCase() || 'A';

  const displayScore = entry?.rating ?? entry?.score ?? anime.score ?? null;
  const statusMeta = entry ? STATUS_META[entry.status] : null;
  const dubWatchMeta = dubWatchLabel ? DUB_WATCH_META[dubWatchLabel] : null;
  const nextEpLabel = formatNextEpCountdown(
    anime.nextEpisode,
    nowSec,
    entry?.status === 'completed',
  );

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
    synopsis: anime.synopsis || null,
    year: anime.year ?? null,
  };

  const overlayMeta = [anime.format || 'TV', anime.year ? String(anime.year) : null]
    .filter(Boolean)
    .join(' · ');
  const overlayGenres = (anime.genres ?? []).slice(0, 2);
  const overlaySynopsis = getAnimeSynopsis(anime);
  const hasTopRightBadge = Boolean(dubWatchMeta || statusMeta || (!entry && isUpcoming));

  const staggerStyle =
    animateEntrance && index < 12
      ? ({ '--d': `${index * 60}ms` } as CSSProperties)
      : undefined;

  return (
    <article
      style={staggerStyle}
      className={cn(
        'ax-card group relative flex h-full flex-col',
        animateEntrance && index < 12 && 'ax-up',
      )}
    >
      <div className="ax-poster-wrap relative">
        <Link
          href={`/anime/${anime.id}`}
          className="block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
        >
          <div
            className="ax-poster-shine ax-cut-poster relative aspect-[2/3] w-full overflow-hidden"
            style={{
              background: `radial-gradient(circle at 25% 18%, ${gradB}, transparent 58%), radial-gradient(circle at 85% 92%, ${gradC}, transparent 55%), linear-gradient(160deg, ${gradA}, #0a0a0f)`,
            }}
          >
            {poster && !imgError ? (
              <Image
                src={poster}
                alt={title}
                fill
                unoptimized
                priority={index < 6}
                loading={index < 6 ? undefined : 'lazy'}
                sizes="(max-width: 700px) 50vw, 18vw"
                onError={() => setImgError(true)}
                className="object-cover"
              />
            ) : (
              <>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(255,255,255,0.2) 1px, transparent 1.5px) 0 0 / 10px 10px',
                    maskImage: 'linear-gradient(20deg, #000, transparent 60%)',
                    WebkitMaskImage: 'linear-gradient(20deg, #000, transparent 60%)',
                  }}
                />
                <span
                  aria-hidden="true"
                  className="font-ax-display pointer-events-none absolute bottom-[-26px] left-2.5 leading-none text-white opacity-[0.13] select-none text-[11rem]"
                >
                  {initial}
                </span>
              </>
            )}

            {/* Top-left rank badge or score pill (fades when overlay opens) */}
            <div
              className={cn(
                'pointer-events-none transition-opacity duration-200 motion-reduce:transition-none [@media(hover:hover)]:group-hover:opacity-0 group-has-[:focus-visible]:opacity-0',
                menuOpen && 'opacity-0',
              )}
            >
              {typeof rankBadge === 'number' ? (
                <span className="absolute top-2.5 left-2.5 z-10 rounded-full border border-[rgba(196,181,253,0.12)] bg-[rgba(10,10,15,0.75)] px-[9px] py-1 text-[0.72rem] font-bold text-[#f5f3ff] backdrop-blur-[6px] tabular-nums">
                  #{rankBadge}
                </span>
              ) : (
                typeof displayScore === 'number' &&
                displayScore > 0 && (
                  <span className="absolute top-2.5 left-2.5 z-10 rounded-full border border-[rgba(196,181,253,0.12)] bg-[rgba(10,10,15,0.65)] px-[9px] py-1 text-[0.72rem] font-semibold text-[#f5f3ff] backdrop-blur-[6px] tabular-nums">
                    <span className="text-[#fbbf24]">★</span> {displayScore.toFixed(1)}
                  </span>
                )
              )}

              {(hasReleasedEpisode || hasDub) && (
                <div className="absolute bottom-2 left-2 z-10 flex items-center gap-1">
                  {hasReleasedEpisode && (
                    <span className="rounded bg-[#0a0a0f]/82 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-[#e9d5ff] ring-1 ring-white/15 backdrop-blur-xs">
                      SUB
                    </span>
                  )}
                  {hasDub && (
                    <span className="rounded bg-[#7c3aed]/88 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white ring-1 ring-[#c4b5fd]/35 backdrop-blur-xs">
                      DUB
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </Link>

        {/* Top-right Dub Watch / Status Chip OR Follow Button (sibling above Link & hover overlay) */}
        {dubWatchMeta && dubWatchLabel ? (
          <span
            className="pointer-events-none absolute top-2.5 right-2.5 z-30 rounded-full px-[9px] py-1 text-[0.72rem] font-semibold tracking-[0.05em] backdrop-blur-[6px]"
            style={{
              color: dubWatchMeta.color,
              backgroundColor: dubWatchMeta.bg,
              border: `1px solid ${dubWatchMeta.border}`,
            }}
          >
            {dubWatchLabel}
          </span>
        ) : statusMeta ? (
          <span
            className="pointer-events-none absolute top-2.5 right-2.5 z-30 rounded-full px-[9px] py-1 text-[0.72rem] font-semibold tracking-[0.05em] backdrop-blur-[6px]"
            style={{
              color: statusMeta.color,
              backgroundColor: statusMeta.bg,
              border: `1px solid ${statusMeta.border}`,
            }}
          >
            {statusMeta.label}
          </span>
        ) : !entry && isUpcoming ? (
          <button
            type="button"
            aria-label={isFollowing ? `Unfollow ${title}` : `Follow ${title}`}
            aria-pressed={isFollowing}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              void toggleFollow(anime.id, {
                ...snapshot,
                airing_status: anime.status ?? 'Not yet aired',
                start_date: startDateStr,
              });
            }}
            className={cn(
              'absolute top-2 right-2 z-30 inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold backdrop-blur-md cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]',
              isFollowing
                ? 'border-accent bg-accent-tint text-accent'
                : 'border-white/15 bg-bg/85 text-text transition-colors hover:border-accent hover:text-accent motion-reduce:transition-none',
            )}
          >
            <Bell className={cn('h-3 w-3', isFollowing && 'fill-current')} aria-hidden="true" />
            <span>{isFollowing ? 'Following' : 'Follow'}</span>
          </button>
        ) : null}

        {/* Hover / Keyboard Focus Synopsis Overlay (never sticks on touch tap) */}
        <div
          className={cn(
            'ax-cut-poster pointer-events-none absolute inset-0 z-20 flex flex-col justify-between bg-[#0a0a0f]/90 p-3 backdrop-blur-[3px] transition-opacity duration-200 motion-reduce:transition-none',
            menuOpen
              ? 'opacity-100'
              : 'opacity-0 [@media(hover:hover)]:group-hover:opacity-100 group-has-[:focus-visible]:opacity-100',
          )}
        >
          <Link
            href={`/anime/${anime.id}`}
            tabIndex={-1}
            aria-hidden="true"
            className={cn(
              'block flex-1 space-y-1.5 overflow-hidden focus-visible:outline-none',
              menuOpen
                ? 'pointer-events-auto'
                : 'pointer-events-none [@media(hover:hover)]:group-hover:pointer-events-auto group-has-[:focus-visible]:pointer-events-auto',
            )}
          >
            <p
              className={cn(
                'font-semibold leading-snug text-[#f5f3ff] line-clamp-2 text-xs sm:text-[13px]',
                hasTopRightBadge && 'pr-24',
              )}
            >
              {title}
            </p>
            {overlayMeta && (
              <p className="truncate text-[11px] font-medium text-[#c4b5fd] tabular-nums">
                {overlayMeta}
              </p>
            )}
            {overlayGenres.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {overlayGenres.map((genre) => (
                  <span
                    key={genre}
                    className="rounded-md border border-white/10 bg-[#191927]/90 px-1.5 py-0.5 text-[10px] font-medium text-[#f5f3ff]/90"
                  >
                    {genre}
                  </span>
                ))}
              </div>
            )}
            <p className="line-clamp-4 pt-0.5 text-[11px] leading-relaxed text-[#9a9ab0]">
              {overlaySynopsis}
            </p>
          </Link>

          <div
            className={cn(
              'pt-2',
              menuOpen
                ? 'pointer-events-auto'
                : 'pointer-events-none [@media(hover:hover)]:group-hover:pointer-events-auto group-has-[:focus-visible]:pointer-events-auto',
            )}
          >
            {onRemoveDubWatch ? (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onRemoveDubWatch();
                }}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#7f2a2a] bg-[#1a1114]/90 px-3 text-xs font-semibold text-[#fca5a5] transition-colors hover:bg-[#dc2626] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Remove</span>
              </button>
            ) : resolvedVariant === 'library' && entry && onEdit ? (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onEdit(entry);
                }}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[linear-gradient(135deg,#7c3aed,#c026d3)] px-3 text-xs font-semibold text-white shadow-md transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Manage entry</span>
              </button>
            ) : (
              <AddToListMenu
                anilistId={anime.id}
                airingStatus={airingStatus}
                snapshot={snapshot}
                variant="card"
                onOpenChange={setMenuOpen}
              />
            )}
          </div>
        </div>
      </div>

      {/* Title + Metadata below poster */}
      <Link
        href={`/anime/${anime.id}`}
        className="mt-3 block px-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
      >
        <h3
          title={title}
          className={cn(
            'truncate font-semibold leading-[1.25] text-[#f5f3ff] transition-colors [@media(hover:hover)]:group-hover:text-[#c4b5fd] motion-reduce:transition-none',
            compact ? 'text-[0.88rem]' : 'text-[0.95rem]',
          )}
        >
          {title}
        </h3>
        <p className="mt-[3px] truncate text-[0.78rem] text-[#7a76a0] tabular-nums">
          {metaMode === 'genre'
            ? anime.genres[0] || anime.format || 'Anime'
            : anime.format || 'TV'}
          {anime.episodes ? ` · ${anime.episodes} eps` : ''}
        </p>
      </Link>

      {/* Bottom pill + touch-only Library edit button */}
      {(nextEpLabel || releaseLabel || (resolvedVariant === 'library' && entry && onEdit)) && (
        <div
          className={cn(
            'mt-[7px] flex items-center justify-between gap-2 px-0.5',
            !(nextEpLabel || releaseLabel) && '[@media(hover:hover)]:hidden',
          )}
        >
          {nextEpLabel ? (
            <span className="inline-block rounded-full border border-[rgba(124,58,237,0.38)] bg-[rgba(124,58,237,0.16)] px-2.5 py-1 text-[0.7rem] font-semibold tracking-[0.08em] text-[#c4b5fd] tabular-nums">
              {nextEpLabel}
            </span>
          ) : releaseLabel ? (
            <span className="inline-block rounded-full border border-[rgba(124,58,237,0.38)] bg-[rgba(124,58,237,0.16)] px-2.5 py-1 text-[0.7rem] font-semibold tracking-[0.04em] text-[#c4b5fd] tabular-nums">
              {releaseLabel === 'TBA' ? 'Release: TBA' : `Releases ${releaseLabel}`}
            </span>
          ) : (
            <span />
          )}

          {resolvedVariant === 'library' && entry && onEdit && (
            <button
              type="button"
              aria-label={`Edit notes and status for ${title}`}
              onClick={() => onEdit(entry)}
              className="hidden h-7 w-7 items-center justify-center rounded-lg border border-[rgba(196,181,253,0.12)] bg-[#13131c] text-[#7a76a0] transition-colors hover:border-[#7c3aed] hover:text-[#f5f3ff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] [@media(hover:none)]:flex cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {footerSlot}
    </article>
  );
}
