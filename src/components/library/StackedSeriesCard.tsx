'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import Image from 'next/image';
import { Layers, Tag } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import { useLibrary, type LibraryEntry } from '@/components/providers/LibraryProvider';
import type { LibraryCardGroup } from '@/lib/series/types';
import { collectUniqueUserTags } from '@/lib/tagUtils';
import { useAnyDubStatus } from '@/lib/dubs/useDubStatus';
import { CardStatusBadge, SubDubBadges } from '@/components/ui/CardStatusBadge';
import { TagEditor } from '@/components/tracking/TagEditor';
import { cn } from '@/lib/utils';
import { getFallbackGradient } from './libraryUtils';

interface StackedSeriesCardProps {
  group: LibraryCardGroup<LibraryEntry>;
  enrichedMap: Record<number, Anime>;
  index: number;
  animateEntrance?: boolean;
  onOpen: (group: LibraryCardGroup<LibraryEntry>) => void;
}

const MAX_DOTS = 10;

export function StackedSeriesCard({
  group,
  enrichedMap,
  index,
  animateEntrance = false,
  onOpen,
}: StackedSeriesCardProps) {
  const [imgError, setImgError] = useState(false);
  const [tagOpen, setTagOpen] = useState(false);
  const tagBoxRef = useRef<HTMLDivElement>(null);
  const { allTags, updateSeriesTags } = useLibrary();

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

  const stackTags = useMemo(() => collectUniqueUserTags(group.entries), [group.entries]);
  const stackIds = useMemo(() => group.entries.map((e) => e.anilist_id), [group.entries]);
  const stackMalIds = useMemo(
    () => group.entries.map((e) => enrichedMap[e.anilist_id]?.malId ?? e.mal_id),
    [group.entries, enrichedMap],
  );
  const stackDubStatus = useAnyDubStatus(stackMalIds);
  const hasDub = stackDubStatus === 'full' || stackDubStatus === 'partial';

  // Poster: latest completed season in the chronological stack
  const latestEntry = group.entries[group.entries.length - 1];
  const enrichedLatest = enrichedMap[latestEntry.anilist_id];
  const poster = enrichedLatest?.image || latestEntry.image_url || '';
  const [gradA, gradB, gradC] = getFallbackGradient(group.title);
  const initial = group.title.trim().slice(0, 1).toUpperCase() || 'A';

  const watchedCount = group.entries.length;
  const releasedTotal = Math.max(watchedCount, group.releasedSeasonCount);
  const displayRating = group.averageRating;

  const totalDots = Math.min(releasedTotal, MAX_DOTS);
  const filledDots = Math.min(watchedCount, totalDots);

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
      <button
        type="button"
        onClick={() => onOpen(group)}
        aria-label={`Open ${group.title} stack (${watchedCount} of ${releasedTotal} seasons watched)`}
        className="flex h-full w-full flex-col text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] cursor-pointer"
      >
        {/* Poster with two offset stacked edges behind (up and right), keeping front poster exact 2:3 & aligned with normal cards */}
        <div className="ax-poster-wrap relative w-full">
          {/* Back-most edge (up 6px, right 6px) */}
          <div
            aria-hidden="true"
            className="ax-cut-poster pointer-events-none absolute -top-[6px] -right-[6px] bottom-[6px] left-[6px] border border-[rgba(196,181,253,0.18)] bg-[#171426]"
          />
          {/* Middle edge (up 3px, right 3px) */}
          <div
            aria-hidden="true"
            className="ax-cut-poster pointer-events-none absolute -top-[3px] -right-[3px] bottom-[3px] left-[3px] border border-[rgba(168,85,247,0.35)] bg-[#1f1933]"
          />

          {/* Main front poster */}
          <div
            className="ax-poster-shine ax-cut-poster relative z-10 aspect-[2/3] w-full overflow-hidden border border-[rgba(196,181,253,0.16)]"
            style={{
              background: `radial-gradient(circle at 25% 18%, ${gradB}, transparent 58%), radial-gradient(circle at 85% 92%, ${gradC}, transparent 55%), linear-gradient(160deg, ${gradA}, #0a0a0f)`,
            }}
          >
            {poster && !imgError ? (
              <Image
                src={poster}
                alt={group.title}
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

            {/* Top-left average rating pill */}
            {typeof displayRating === 'number' && displayRating > 0 && (
              <span className="pointer-events-none absolute top-2.5 left-2.5 z-10 rounded-full border border-[rgba(196,181,253,0.12)] bg-[rgba(10,10,15,0.68)] px-[9px] py-1 text-[0.72rem] font-semibold text-[#f5f3ff] backdrop-blur-[6px] tabular-nums">
                <span className="text-[#fbbf24]">★</span> {displayRating.toFixed(1)}
              </span>
            )}

            {/* Top-right seasons count pill + compact completed status */}
            <div className="pointer-events-none absolute top-2.5 right-2.5 z-10 flex items-center gap-1">
              <span className="inline-flex items-center gap-1 rounded-full border border-[rgba(192,38,211,0.5)] bg-[rgba(17,13,30,0.86)] px-[9px] py-1 text-[0.72rem] font-semibold text-[#f0abfc] backdrop-blur-[6px] tabular-nums">
                <Layers className="h-3 w-3 text-[#e879f9]" aria-hidden="true" />
                <span>{watchedCount} seasons</span>
              </span>
              <CardStatusBadge status="completed" iconOnly />
            </div>

            {/* Bottom-left SUB/DUB */}
            <SubDubBadges
              hasSub
              hasDub={hasDub}
              className="pointer-events-none absolute bottom-2 left-2 z-10"
            />
          </div>
        </div>

        {/* Series title (1 line with ellipsis + full title tooltip) + Dots + X of Y */}
        <div className="mt-3 px-0.5">
          <h3
            title={group.title}
            className="truncate text-[0.95rem] font-semibold leading-[1.25] text-[#f5f3ff] transition-colors [@media(hover:hover)]:group-hover:text-[#c4b5fd] motion-reduce:transition-none"
          >
            {group.title}
          </h3>

          <div className="mt-[6px] flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1" aria-hidden="true">
              {Array.from({ length: totalDots }).map((_, dotIdx) => {
                const watched = dotIdx < filledDots;
                return (
                  <span
                    key={dotIdx}
                    className={cn(
                      'h-1.5 w-1.5 shrink-0 rounded-full',
                      watched
                        ? 'bg-gradient-to-r from-[#a855f7] to-[#e879f9]'
                        : 'bg-white/15',
                    )}
                  />
                );
              })}
              {releasedTotal > MAX_DOTS && (
                <span className="text-[10px] font-semibold text-[#7a76a0]">+</span>
              )}
            </div>

            <span className="shrink-0 text-[0.74rem] font-medium text-[#a9a5c4] tabular-nums">
              {watchedCount} of {releasedTotal}
            </span>
          </div>
        </div>
      </button>

      {/* Hover / Focus tag button & popover (sibling of main button to avoid nested buttons) */}
      <div
        ref={tagBoxRef}
        className={cn(
          'pointer-events-none absolute right-2.5 bottom-14 z-30 transition-opacity duration-200 motion-reduce:transition-none',
          tagOpen
            ? 'pointer-events-auto opacity-100'
            : 'opacity-0 [@media(hover:hover)]:group-hover:pointer-events-auto [@media(hover:hover)]:group-hover:opacity-100 group-has-[:focus-visible]:pointer-events-auto group-has-[:focus-visible]:opacity-100',
        )}
      >
        <button
          type="button"
          aria-label={`Manage tags for ${group.title} series`}
          aria-expanded={tagOpen}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setTagOpen((v) => !v);
          }}
          className={cn(
            'flex h-9 w-9 items-center justify-center rounded-lg border shadow-lg backdrop-blur-md transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]',
            tagOpen || stackTags.length > 0
              ? 'border-[#a855f7] bg-[#1f1636]/95 text-[#e9d5ff]'
              : 'border-white/20 bg-[#12101a]/90 text-[#c4b5fd] hover:border-[#a855f7] hover:text-white',
          )}
        >
          <Tag className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        {tagOpen && (
          <div
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className="absolute right-0 bottom-11 z-40 w-56 rounded-xl border border-[#3a2a63] bg-[#12101a]/95 p-2.5 shadow-2xl backdrop-blur-xl"
          >
            <TagEditor
              variant="popover"
              tags={stackTags}
              existingTags={allTags}
              onAddTag={async (tag) => {
                await updateSeriesTags(stackIds, { type: 'add', tag });
              }}
              onRemoveTag={async (tag) => {
                await updateSeriesTags(stackIds, { type: 'remove', tag });
              }}
            />
          </div>
        )}
      </div>
    </article>
  );
}
