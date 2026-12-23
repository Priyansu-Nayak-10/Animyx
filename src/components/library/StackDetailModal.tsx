'use client';

import { useEffect, useId, useRef } from 'react';
import Link from 'next/link';
import { Edit3, Layers, Star, Unlink, X } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import type { LibraryEntry } from '@/components/providers/LibraryProvider';
import type { LibraryCardGroup } from '@/lib/series/types';
import { PosterVisual } from './PosterVisual';
import { STATUS_META } from './libraryUtils';

interface StackDetailModalProps {
  group: LibraryCardGroup<LibraryEntry> | null;
  enrichedMap: Record<number, Anime>;
  onClose: () => void;
  onEditEntry: (entry: LibraryEntry) => void;
  onRemoveFromStack: (entry: LibraryEntry) => void;
}

export function StackDetailModal({
  group,
  enrichedMap,
  onClose,
  onEditEntry,
  onRemoveFromStack,
}: StackDetailModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!group) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [group, onClose]);

  if (!group) return null;

  const watchedCount = group.entries.length;
  const releasedTotal = Math.max(watchedCount, group.releasedSeasonCount);
  const progressPct = Math.min(100, Math.round((watchedCount / Math.max(1, releasedTotal)) * 100));
  const completedMeta = STATUS_META.completed;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[24px] border border-[#3a2a63] bg-[#13131c] shadow-2xl sm:max-w-lg sm:rounded-[24px]"
      >
        {/* Mobile sheet drag indicator */}
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-white/15" />
        </div>

        {/* Header */}
        <div className="border-b border-[rgba(196,181,253,0.12)] px-5 pt-4 pb-4 sm:px-6 sm:pt-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#e879f9] uppercase">
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Series stack</span>
              </div>
              <h2
                id={titleId}
                className="mt-1 font-heading text-lg font-bold leading-snug text-[#f5f3ff] sm:text-xl"
              >
                {group.title}
              </h2>
              <p className="mt-1 text-xs font-medium text-[#a9a5c4] tabular-nums">
                {watchedCount} of {releasedTotal} seasons watched
              </p>
            </div>

            <button
              type="button"
              aria-label="Close series stack"
              onClick={onClose}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[rgba(196,181,253,0.12)] bg-[#191927] text-[#a9a5c4] transition-colors hover:border-[#7c3aed] hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Progress bar */}
          <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-[#221f36]">
            <div
              className="h-full rounded-full transition-[width] duration-300"
              style={{
                width: `${progressPct}%`,
                background: 'linear-gradient(90deg, #7c3aed, #c026d3, #e879f9)',
              }}
            />
          </div>
        </div>

        {/* Watched seasons list */}
        <div className="ax-schedule-scroll flex-1 space-y-2.5 overflow-y-auto p-4 sm:p-5">
          {group.entries.map((entry, idx) => {
            const enriched = enrichedMap[entry.anilist_id];
            const memberMeta = group.seriesMembers.find(
              (m) => m.anilist_id === entry.anilist_id,
            );
            const title =
              entry.title ||
              enriched?.title ||
              memberMeta?.title ||
              `Anime #${entry.anilist_id}`;
            const imageUrl =
              enriched?.image || entry.image_url || memberMeta?.image_url || null;
            const year = entry.year ?? enriched?.year ?? memberMeta?.year ?? null;
            const episodes =
              entry.episodes_total ?? enriched?.episodes ?? memberMeta?.episodes ?? null;
            const rating = entry.rating;

            return (
              <div
                key={entry.anilist_id}
                className="flex items-center gap-3 rounded-2xl border border-[rgba(196,181,253,0.12)] bg-[#191927] p-3 transition-colors hover:border-[rgba(124,58,237,0.5)]"
              >
                <Link
                  href={`/anime/${entry.anilist_id}`}
                  onClick={onClose}
                  className="w-[46px] shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
                >
                  <PosterVisual
                    title={title}
                    imageUrl={imageUrl}
                    sizes="46px"
                    small
                    priority={idx < 4}
                  />
                </Link>

                <div className="min-w-0 flex-1">
                  <Link
                    href={`/anime/${entry.anilist_id}`}
                    onClick={onClose}
                    title={title}
                    className="block truncate text-sm font-semibold text-[#f5f3ff] hover:text-[#c4b5fd] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
                  >
                    {title}
                  </Link>

                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#a9a5c4] tabular-nums">
                    {year && <span>{year}</span>}
                    {episodes && <span>{episodes} eps</span>}
                    {typeof rating === 'number' && rating > 0 && (
                      <span className="inline-flex items-center gap-0.5 font-semibold text-[#f5f3ff]">
                        <Star className="h-3 w-3 fill-[#fbbf24] text-[#fbbf24]" aria-hidden="true" />
                        {rating}
                      </span>
                    )}
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                      style={{
                        color: completedMeta.color,
                        backgroundColor: completedMeta.bg,
                        border: `1px solid ${completedMeta.border}`,
                      }}
                    >
                      {completedMeta.label}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`Manage entry for ${title}`}
                    title="Manage entry"
                    onClick={() => onEditEntry(entry)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-[rgba(196,181,253,0.12)] bg-[#13131c] text-[#a9a5c4] transition-colors hover:border-[#7c3aed] hover:text-white cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    aria-label={`Remove ${title} from stack`}
                    title="Remove from stack"
                    onClick={() => onRemoveFromStack(entry)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-[rgba(196,181,253,0.12)] bg-[#13131c] text-[#a9a5c4] transition-colors hover:border-[#7f2a2a] hover:text-[#fca5a5] cursor-pointer"
                  >
                    <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
