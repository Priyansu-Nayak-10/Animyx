'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Bell, Tag, Trash2 } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import type { AnimeSnapshot } from '@/lib/actions/snapshot';
import {
  cn,
  formatStartDateString,
  getAnimeSynopsis,
  getAnimeTitle,
  getPosterUrl,
} from '@/lib/utils';
import { useLibrary, type LibraryEntry } from '@/components/providers/LibraryProvider';
import { AddToListMenu } from '@/components/anime/AddToListMenu';
import { TagEditor } from '@/components/tracking/TagEditor';
import { CardStatusBadge } from '@/components/ui/CardStatusBadge';
import { useDubStatus } from '@/lib/dubs/useDubStatus';
import type { DubStatus } from '@/lib/dubs/mydublist';
import {
  DUB_WATCH_META,
  formatNextEpCountdown,
  getFallbackGradient,
  getReleaseBadgeMeta,
  type DubWatchLabel,
} from '@/components/library/libraryUtils';

type AnimeCardVariant = 'library' | 'browse' | 'upcoming';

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
  initialDubStatus?: DubStatus;
  showHoverSynopsis?: boolean;
  compactStatusControls?: boolean;
  showTagButton?: boolean;
  titleLines?: 1 | 2;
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
  initialDubStatus,
  showHoverSynopsis = true,
  compactStatusControls = false,
  showTagButton = true,
  titleLines = 1,
  footerSlot,
}: AnimeCardProps) {
  const { entries, allTags, follows, toggleFollow, updateSeriesTags } = useLibrary();
  const [menuOpen, setMenuOpen] = useState(false);
  const [tagOpen, setTagOpen] = useState(false);
  const tagBoxRef = useRef<HTMLDivElement>(null);
  const [imgError, setImgError] = useState(false);
  const [localNowSec, setLocalNowSec] = useState<number | null>(null);

  useEffect(() => {
    if (!tagOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (tagBoxRef.current && !tagBoxRef.current.contains(e.target as Node)) {
        setTagOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTagOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [tagOpen]);

  useEffect(() => {
    if (nowSecProp !== undefined) return;
    const id = window.setTimeout(() => setLocalNowSec(Math.floor(Date.now() / 1000)), 0);
    return () => window.clearTimeout(id);
  }, [nowSecProp]);

  const nowSec = nowSecProp !== undefined ? nowSecProp : localNowSec;
  const dubStatus = useDubStatus(anime.malId, initialDubStatus);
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
  const title = getAnimeTitle(anime);
  const poster = getPosterUrl(anime);
  const [gradA, gradB, gradC] = getFallbackGradient(title);
  const initial = title.trim().slice(0, 1).toUpperCase() || 'A';

  const displayScore = entry?.rating ?? entry?.score ?? anime.score ?? null;
  const releaseBadge = getReleaseBadgeMeta(airingStatus, anime.rawStatus ?? anime.status);
  const dubWatchMeta = dubWatchLabel ? DUB_WATCH_META[dubWatchLabel] : null;
  const nextEpLabel = formatNextEpCountdown(
    anime.nextEpisode,
    nowSec,
    entry?.status === 'completed',
  );
  const airingCountdown = nextEpLabel && nextEpLabel !== 'Completed' ? nextEpLabel : null;

  const snapshot: Partial<AnimeSnapshot> = {
    mal_id: anime.malId ?? null,
    title,
    image_url: poster || null,
    format: anime.format ?? null,
    episodes_total: anime.episodes ?? null,
    duration_minutes: anime.duration ?? null,
    score: anime.score ?? null,
    genres: anime.genres ?? [],
    studios: anime.studios ?? [],
    airing_status: anime.status ?? null,
    synopsis: anime.synopsis || null,
    year: anime.year ?? null,
  };

  const overlayMeta = [anime.format || 'TV', anime.year ? String(anime.year) : null]
    .filter(Boolean)
    .join(' · ');
  const overlayGenres = (anime.genres ?? []).slice(0, 2);
  const overlaySynopsis = getAnimeSynopsis(anime);
  const hasTopRightBadge = Boolean(!entry && isUpcoming);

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

            {/* Top-left rank/score + Upcoming below it (fades when overlay opens) */}
            <div
              className={cn(
                'pointer-events-none transition-opacity duration-200 motion-reduce:transition-none [@media(hover:hover)]:group-hover:opacity-0 group-has-[:focus-visible]:opacity-0',
                (menuOpen || tagOpen) && 'opacity-0',
              )}
            >
              {(typeof rankBadge === 'number' ||
                (typeof displayScore === 'number' && displayScore > 0) ||
                releaseBadge?.label === 'Upcoming') && (
                <div className="absolute top-2 left-2 z-10 flex flex-col items-start gap-1">
                  {typeof rankBadge === 'number' ? (
                    <span className="rounded-full border border-[rgba(196,181,253,0.12)] bg-[rgba(10,10,15,0.75)] px-[9px] py-1 text-[0.72rem] font-bold text-[#f5f3ff] backdrop-blur-[6px] tabular-nums">
                      #{rankBadge}
                    </span>
                  ) : (
                    typeof displayScore === 'number' &&
                    displayScore > 0 && (
                      <span className="rounded-full border border-[rgba(196,181,253,0.12)] bg-[rgba(10,10,15,0.65)] px-[9px] py-1 text-[0.72rem] font-semibold text-[#f5f3ff] backdrop-blur-[6px] tabular-nums">
                        <span className="text-[#fbbf24]">★</span> {displayScore.toFixed(1)}
                      </span>
                    )
                  )}

                  {releaseBadge?.label === 'Upcoming' && (
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-[0.04em] backdrop-blur-[6px]"
                      style={{
                        color: releaseBadge.color,
                        backgroundColor: releaseBadge.bg,
                        border: `1px solid ${releaseBadge.border}`,
                      }}
                    >
                      Upcoming
                    </span>
                  )}
                </div>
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

              {(releaseBadge?.label === 'Airing' || (dubWatchMeta && dubWatchLabel)) && (
                <div className="absolute right-2 bottom-2 z-10 flex flex-col items-end gap-1">
                  {dubWatchMeta && dubWatchLabel && (
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-[0.04em] backdrop-blur-[6px]"
                      style={{
                        color: dubWatchMeta.color,
                        backgroundColor: dubWatchMeta.bg,
                        border: `1px solid ${dubWatchMeta.border}`,
                      }}
                    >
                      {dubWatchLabel}
                    </span>
                  )}
                  {releaseBadge?.label === 'Airing' && (
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-[0.04em] backdrop-blur-[6px]"
                      style={{
                        color: releaseBadge.color,
                        backgroundColor: releaseBadge.bg,
                        border: `1px solid ${releaseBadge.border}`,
                      }}
                    >
                      Airing
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </Link>

        {/* Top-right: Follow bell for unadded Upcoming; on mobile (<md), interactive badge/+ button; on desktop (md+), non-clickable status label */}
        {!entry && isUpcoming ? (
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
              'absolute top-2 right-2 z-30 inline-flex min-h-7 items-center gap-1 rounded-full border px-2 text-[10px] font-semibold backdrop-blur-md cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] after:absolute after:-inset-2 after:content-[""]',
              isFollowing
                ? 'border-accent bg-accent-tint text-accent'
                : 'border-white/15 bg-bg/85 text-text transition-colors hover:border-accent hover:text-accent motion-reduce:transition-none',
            )}
          >
            <Bell className={cn('h-3 w-3', isFollowing && 'fill-current')} aria-hidden="true" />
            <span>{isFollowing ? 'Following' : 'Follow'}</span>
          </button>
        ) : (
          <>
            {!onRemoveDubWatch && (!isUpcoming || entry) && (
              <div className="absolute top-2 right-2 z-30 md:hidden">
                <AddToListMenu
                  anilistId={anime.id}
                  airingStatus={airingStatus}
                  snapshot={snapshot}
                  variant="badge"
                  badgeIconOnly={compactStatusControls}
                  onEdit={resolvedVariant === 'library' && entry && onEdit ? () => onEdit(entry) : undefined}
                  onOpenChange={setMenuOpen}
                />
              </div>
            )}
            {entry && (
              <CardStatusBadge
                status={entry.status}
                iconOnly={compactStatusControls}
                className={cn(
                  'pointer-events-none absolute top-2 right-2 z-30 hidden transition-opacity duration-200 md:inline-flex motion-reduce:transition-none [@media(hover:hover)]:group-hover:opacity-0 group-has-[:focus-visible]:opacity-0',
                  (menuOpen || tagOpen) && 'opacity-0',
                )}
              />
            )}
          </>
        )}

        {/* Hover / Keyboard Focus Overlay (synopsis shown only in grid layouts) */}
        <div
          className={cn(
            'ax-cut-poster pointer-events-none absolute inset-0 z-20 flex flex-col p-3 transition-opacity duration-200 motion-reduce:transition-none',
            showHoverSynopsis
              ? 'justify-between bg-[#0a0a0f]/90 backdrop-blur-[3px]'
              : 'justify-end bg-gradient-to-t from-[#0a0a0f]/90 via-[#0a0a0f]/35 to-transparent',
            menuOpen || tagOpen
              ? 'opacity-100'
              : 'opacity-0 [@media(hover:hover)]:group-hover:opacity-100 group-has-[:focus-visible]:opacity-100',
          )}
        >
          {showHoverSynopsis && (
            <Link
              href={`/anime/${anime.id}`}
              tabIndex={-1}
              aria-hidden="true"
              className={cn(
                'block flex-1 space-y-1.5 overflow-hidden focus-visible:outline-none',
                menuOpen || tagOpen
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
          )}

          <div
            ref={tagBoxRef}
            className={cn(
              'relative pt-2',
              menuOpen || tagOpen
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
            ) : !isUpcoming || entry ? (
              <div className="flex items-center gap-1.5">
                <div className="min-w-0 flex-1">
                  <AddToListMenu
                    anilistId={anime.id}
                    airingStatus={airingStatus}
                    snapshot={snapshot}
                    variant={resolvedVariant === 'library' && entry ? 'library' : 'card'}
                    useStatusIcon={compactStatusControls}
                    shortPlannedLabel={compactStatusControls}
                    triggerClassName={compactStatusControls ? 'px-2.5' : undefined}
                    onEdit={resolvedVariant === 'library' && entry && onEdit ? () => onEdit(entry) : undefined}
                    onOpenChange={setMenuOpen}
                  />
                </div>
                {entry && showTagButton && (
                  <button
                    type="button"
                    aria-label={`Manage tags for ${title}`}
                    aria-expanded={tagOpen}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setTagOpen((v) => !v);
                    }}
                    className={cn(
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]',
                      tagOpen || (entry.tags?.length ?? 0) > 0
                        ? 'border-[#a855f7] bg-[#1f1636] text-[#e9d5ff]'
                        : 'border-white/15 bg-[#191927]/95 text-[#c4b5fd] hover:border-[#a855f7] hover:text-white',
                    )}
                  >
                    <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ) : null}

            {entry && showTagButton && tagOpen && (
              <div
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                className="absolute right-0 bottom-11 left-0 z-40 rounded-xl border border-[#3a2a63] bg-[#12101a]/95 p-2.5 shadow-2xl backdrop-blur-xl"
              >
                <TagEditor
                  variant="popover"
                  tags={entry.tags ?? []}
                  existingTags={allTags}
                  onAddTag={async (tag) => {
                    await updateSeriesTags([anime.id], { type: 'add', tag });
                  }}
                  onRemoveTag={async (tag) => {
                    await updateSeriesTags([anime.id], { type: 'remove', tag });
                  }}
                />
              </div>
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
            'font-semibold leading-[1.25] text-[#f5f3ff] transition-colors [@media(hover:hover)]:group-hover:text-[#c4b5fd] motion-reduce:transition-none',
            titleLines === 2 ? 'line-clamp-2 min-h-[2.5em]' : 'truncate',
            compact ? 'text-[0.88rem]' : 'text-[0.95rem]',
          )}
        >
          {title}
        </h3>
        <p className="mt-[3px] truncate text-[0.78rem] text-[#7a76a0] tabular-nums">
          {metaMode === 'genre'
            ? anime.genres[0] || (anime.format === 'TV_SHORT' ? 'TV Short' : anime.format) || 'Anime'
            : (anime.format === 'TV_SHORT' ? 'TV Short' : anime.format) || 'TV'}
          {anime.episodes ? ` · ${anime.episodes} eps` : ''}
        </p>
      </Link>

      {(airingCountdown || (!onRemoveDubWatch && (!isUpcoming || entry))) && (
        <div
          className={cn(
            'mt-[7px] flex items-center justify-between gap-2 px-0.5',
            !airingCountdown && 'max-md:hidden [@media(hover:hover)]:hidden',
          )}
        >
          {airingCountdown ? (
            <span className="inline-block whitespace-nowrap rounded-full border border-[rgba(124,58,237,0.38)] bg-[rgba(124,58,237,0.16)] px-2.5 py-1 text-[0.7rem] font-semibold tracking-[0.08em] text-[#c4b5fd] tabular-nums">
              {airingCountdown}
            </span>
          ) : (
            <span />
          )}

          {!onRemoveDubWatch && (!isUpcoming || entry) && (
            <div className="hidden md:[@media(hover:none)]:block">
              <AddToListMenu
                anilistId={anime.id}
                airingStatus={airingStatus}
                snapshot={snapshot}
                variant="compact"
                onEdit={resolvedVariant === 'library' && entry && onEdit ? () => onEdit(entry) : undefined}
              />
            </div>
          )}
        </div>
      )}

      {footerSlot}
    </article>
  );
}
