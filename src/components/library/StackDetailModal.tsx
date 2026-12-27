'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';
import Link from 'next/link';
import {
  Check,
  ChevronDown,
  Edit3,
  Film,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Star,
  Unlink,
  X,
} from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import type { LibraryEntry } from '@/components/providers/LibraryProvider';
import { getSeriesExtrasAction } from '@/lib/actions/series';
import { getStatusLabel, isStatusAllowed } from '@/lib/libraryStatus';
import type {
  LibraryCardGroup,
  SeriesExtraItem,
  SeriesMemberRecord,
} from '@/lib/series/types';
import { cn } from '@/lib/utils';
import { useDubStatus } from '@/lib/dubs/useDubStatus';
import { SubDubBadges, hasAnimeReleasedEpisode } from '@/components/ui/CardStatusBadge';
import { PosterVisual } from './PosterVisual';
import { STATUS_META } from './libraryUtils';

function SeasonAudioBadges({
  malId,
  rawStatus,
}: {
  malId?: number | null;
  rawStatus?: string | null;
}) {
  const dubStatus = useDubStatus(malId);
  const hasSub = hasAnimeReleasedEpisode({ rawStatus });
  const hasDub = dubStatus === 'full' || dubStatus === 'partial';
  return <SubDubBadges hasSub={hasSub} hasDub={hasDub} compact />;
}

interface StackDetailModalProps {
  group: LibraryCardGroup<LibraryEntry> | null;
  enrichedMap: Record<number, Anime>;
  allEntries: Map<number, LibraryEntry>;
  excludedIds: Set<number>;
  onClose: () => void;
  onEditEntry: (entry: LibraryEntry) => void;
  onRemoveFromStack: (entry: LibraryEntry) => void;
  onAddBackToStack: (anilistId: number) => void;
  onMarkCompleted: (member: SeriesMemberRecord) => Promise<void>;
}

export function StackDetailModal({
  group,
  enrichedMap,
  allEntries,
  excludedIds,
  onClose,
  onEditEntry,
  onRemoveFromStack,
  onAddBackToStack,
  onMarkCompleted,
}: StackDetailModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  const [markingId, setMarkingId] = useState<number | null>(null);
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [extrasLoading, setExtrasLoading] = useState(false);
  const [extrasError, setExtrasError] = useState(false);
  const [extrasByRoot, setExtrasByRoot] = useState<Record<number, SeriesExtraItem[]>>({});
  useModalFocusTrap(Boolean(group), dialogRef, onClose);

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

  const seriesRootId = group?.seriesRootId ?? null;

  // Reset collapsible state when switching to a different series
  useEffect(() => {
    const id = window.setTimeout(() => {
      setExtrasOpen(false);
      setExtrasError(false);
      setExtrasLoading(false);
      setMarkingId(null);
    }, 0);
    return () => window.clearTimeout(id);
  }, [seriesRootId]);

  if (!group) return null;

  const watchedIds = new Set(group.entries.map((e) => e.anilist_id));
  const watchedCount = group.entries.length;
  const releasedTotal = Math.max(watchedCount, group.releasedSeasonCount);
  const progressPct = Math.min(100, Math.round((watchedCount / Math.max(1, releasedTotal)) * 100));
  const completedMeta = STATUS_META.completed;

  // Removed completed seasons from this same series (so user can add them back from the stack too)
  const removedCompletedMembers = group.seriesMembers.filter((m) => {
    if (!excludedIds.has(m.anilist_id)) return false;
    const lib = allEntries.get(m.anilist_id);
    return lib?.status === 'completed';
  });

  // Other TV/ONA seasons in this series not in Completed (and not excluded)
  const otherSeasons = group.seriesMembers.filter((m) => {
    if (watchedIds.has(m.anilist_id)) return false;
    if (excludedIds.has(m.anilist_id)) return false;
    const lib = allEntries.get(m.anilist_id);
    return lib?.status !== 'completed';
  });

  const cachedExtras =
    seriesRootId !== null ? extrasByRoot[seriesRootId] : undefined;

  const handleToggleExtras = async () => {
    const nextOpen = !extrasOpen;
    setExtrasOpen(nextOpen);
    if (!nextOpen || seriesRootId === null || cachedExtras !== undefined || extrasLoading) {
      return;
    }

    setExtrasLoading(true);
    setExtrasError(false);
    try {
      const res = await getSeriesExtrasAction(seriesRootId);
      if (res.ok) {
        setExtrasByRoot((prev) => ({ ...prev, [seriesRootId]: res.items }));
      } else {
        setExtrasError(true);
      }
    } catch {
      setExtrasError(true);
    } finally {
      setExtrasLoading(false);
    }
  };

  const handleMarkClick = async (member: SeriesMemberRecord) => {
    if (markingId !== null) return;
    setMarkingId(member.anilist_id);
    try {
      await onMarkCompleted(member);
    } finally {
      setMarkingId(null);
    }
  };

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

        {/* Scrollable body */}
        <div className="ax-schedule-scroll flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {/* Watched seasons */}
          <section className="space-y-2.5">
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
                      <SeasonAudioBadges
                        malId={enriched?.malId ?? entry.mal_id}
                        rawStatus={enriched?.rawStatus ?? entry.airing_status}
                      />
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
          </section>

          {/* Other seasons (TV/ONA not in Completed) */}
          {otherSeasons.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold tracking-wider text-[#a9a5c4] uppercase">
                Other seasons
              </h3>

              <div className="space-y-2">
                {otherSeasons.map((member) => {
                  const existing = allEntries.get(member.anilist_id);
                  const isAiring =
                    member.raw_status === 'RELEASING' || member.raw_status === 'HIATUS';
                  const isUnreleased = member.raw_status === 'NOT_YET_RELEASED';
                  const canComplete = isStatusAllowed(member.raw_status, 'completed');
                  const isMarking = markingId === member.anilist_id;

                  return (
                    <div
                      key={member.anilist_id}
                      className="flex items-center gap-3 rounded-2xl border border-[rgba(196,181,253,0.1)] bg-[#141320] p-3"
                    >
                      <Link
                        href={`/anime/${member.anilist_id}`}
                        onClick={onClose}
                        className="w-[42px] shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
                      >
                        <PosterVisual
                          title={member.title}
                          imageUrl={member.image_url}
                          sizes="42px"
                          small
                        />
                      </Link>

                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/anime/${member.anilist_id}`}
                          onClick={onClose}
                          title={member.title}
                          className="block truncate text-sm font-medium text-[#f5f3ff] hover:text-[#c4b5fd]"
                        >
                          {member.title}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#7a76a0] tabular-nums">
                          {member.year && <span>{member.year}</span>}
                          {member.episodes && <span>{member.episodes} eps</span>}
                          {existing && (
                            <span className="text-[#c4b5fd]">
                              In {getStatusLabel(existing.status)}
                            </span>
                          )}
                        </div>
                      </div>

                      {isAiring ? (
                        <span className="shrink-0 rounded-full border border-[rgba(96,165,250,0.4)] bg-[rgba(96,165,250,0.14)] px-2.5 py-1 text-[11px] font-semibold text-[#93c5fd]">
                          Airing
                        </span>
                      ) : isUnreleased ? (
                        <span className="shrink-0 rounded-full border border-[rgba(196,181,253,0.22)] bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-[#a9a5c4]">
                          Coming soon
                        </span>
                      ) : canComplete ? (
                        <button
                          type="button"
                          disabled={markingId !== null}
                          onClick={() => void handleMarkClick(member)}
                          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[linear-gradient(135deg,#7c3aed,#c026d3)] px-3 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {isMarking ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{isMarking ? 'Saving…' : 'Mark completed'}</span>
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Removed seasons from this stack (quick restore) */}
          {removedCompletedMembers.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold tracking-wider text-[#7a76a0] uppercase">
                Removed from this stack
              </h3>
              <div className="space-y-1.5">
                {removedCompletedMembers.map((member) => (
                  <div
                    key={member.anilist_id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[rgba(196,181,253,0.1)] bg-[#141320] px-3 py-2"
                  >
                    <span className="truncate text-xs font-medium text-[#a9a5c4]">
                      {member.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => onAddBackToStack(member.anilist_id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[rgba(168,85,247,0.4)] bg-[rgba(124,58,237,0.16)] px-2.5 py-1 text-[11px] font-semibold text-[#e9d5ff] hover:border-[#a855f7] cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>Add back</span>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Extras (collapsed until clicked; loaded lazily via AniList limiter & cache) */}
          <section className="rounded-2xl border border-[rgba(196,181,253,0.12)] bg-[#141320]">
            <button
              type="button"
              aria-expanded={extrasOpen}
              onClick={() => void handleToggleExtras()}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-semibold text-[#e9d5ff] hover:text-white cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Film className="h-3.5 w-3.5 text-[#c084fc]" aria-hidden="true" />
                <span>Extras (Movies, OVAs, Specials &amp; Spin-offs)</span>
              </span>
              <ChevronDown
                className={cn(
                  'h-4 w-4 shrink-0 text-[#a9a5c4] transition-transform',
                  extrasOpen && 'rotate-180',
                )}
                aria-hidden="true"
              />
            </button>

            {extrasOpen && (
              <div className="space-y-2 border-t border-[rgba(196,181,253,0.1)] p-3">
                {extrasLoading ? (
                  <div className="flex items-center justify-center gap-2 py-4 text-xs text-[#a9a5c4]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#c084fc]" aria-hidden="true" />
                    <span>Loading extras…</span>
                  </div>
                ) : extrasError ? (
                  <p className="py-3 text-center text-xs text-[#a9a5c4]">
                    Could not load extras right now.
                  </p>
                ) : !cachedExtras || cachedExtras.length === 0 ? (
                  <p className="py-3 text-center text-xs text-[#a9a5c4]">
                    No related movies, OVAs, specials, or spin-offs found.
                  </p>
                ) : (
                  cachedExtras.map((item) => {
                    const existing = allEntries.get(item.id);
                    return (
                      <Link
                        key={item.id}
                        href={`/anime/${item.id}`}
                        onClick={onClose}
                        className="flex items-center gap-3 rounded-xl border border-transparent bg-[#191927] p-2.5 transition-colors hover:border-[rgba(124,58,237,0.45)]"
                      >
                        <div className="w-[38px] shrink-0">
                          <PosterVisual
                            title={item.title}
                            imageUrl={item.imageUrl}
                            sizes="38px"
                            small
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <p title={item.title} className="truncate text-xs font-semibold text-[#f5f3ff]">
                            {item.title}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#a9a5c4] tabular-nums">
                            <span className="rounded-full border border-[rgba(196,181,253,0.2)] bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-[#c4b5fd]">
                              {item.relationLabel}
                            </span>
                            {item.year && <span>{item.year}</span>}
                            {item.episodes && <span>{item.episodes} eps</span>}
                          </div>
                        </div>

                        {existing ? (
                          <span className="shrink-0 rounded-full border border-[rgba(74,222,128,0.4)] bg-[rgba(74,222,128,0.14)] px-2 py-0.5 text-[10px] font-semibold text-[#4ade80]">
                            {getStatusLabel(existing.status)}
                          </span>
                        ) : (
                          <Plus className="h-3.5 w-3.5 shrink-0 text-[#7a76a0]" aria-hidden="true" />
                        )}
                      </Link>
                    );
                  })
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
