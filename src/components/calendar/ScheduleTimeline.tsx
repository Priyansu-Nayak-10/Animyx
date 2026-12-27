'use client';

import { memo, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, CalendarDays, Play } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { useDubStatus } from '@/lib/dubs/useDubStatus';
import { CardStatusBadge, SubDubBadges, hasAnimeReleasedEpisode } from '@/components/ui/CardStatusBadge';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionError } from '@/components/ui/SectionError';
import { cn, getAnimeTitle } from '@/lib/utils';

export interface TimelineEntry {
  anime: Anime;
  episode: number;
  airingAt: number;
  localTime: string;
}

interface TimelineRowProps {
  item: TimelineEntry;
  isFirst: boolean;
  isLast: boolean;
  isToday: boolean;
  isAired: boolean;
  isHighlighted: boolean;
  isFollowed: boolean;
  setRowRef: (el: HTMLDivElement | null) => void;
}

const TimelineRow = memo(function TimelineRow({
  item,
  isFirst,
  isLast,
  isToday,
  isAired,
  isHighlighted,
  isFollowed,
  setRowRef,
}: TimelineRowProps) {
  const { entries } = useLibrary();
  const libEntry = entries.get(item.anime.id);
  const dubStatus = useDubStatus(item.anime.malId);
  const hasSub = hasAnimeReleasedEpisode({
    rawStatus: item.anime.rawStatus,
    status: item.anime.status,
    nextEpisode: item.anime.nextEpisode,
  });
  const hasDub = dubStatus === 'full' || dubStatus === 'partial';
  const title = getAnimeTitle(item.anime);
  const statusLabel = !isToday ? 'UPCOMING' : isAired ? 'AIRED' : 'UPCOMING';
  const dimmed = isToday && isAired && !isHighlighted;

  return (
    <div
      ref={setRowRef}
      aria-current={isHighlighted ? 'true' : undefined}
      className="relative flex items-stretch gap-2 sm:gap-5"
    >
      {isHighlighted && <span className="sr-only">Airing next</span>}

      {/* Left Time Label */}
      <div className="flex w-11 shrink-0 items-center justify-end sm:w-14">
        <span
          className={cn(
            'font-heading text-xs font-bold tabular-nums sm:text-sm',
            isHighlighted
              ? 'text-purple-200'
              : dimmed
                ? 'text-purple-300/45'
                : 'text-purple-300/75',
          )}
        >
          {item.localTime}
        </span>
      </div>

      {/* Timeline Vertical Line + Dot */}
      <div className="relative flex w-4 shrink-0 items-center justify-center">
        <div
          aria-hidden="true"
          className={cn(
            'absolute left-1/2 w-[2px] -translate-x-1/2 bg-purple-500/25',
            isFirst && isLast
              ? 'hidden'
              : isFirst
                ? 'top-1/2 bottom-0'
                : isLast
                  ? 'top-0 bottom-1/2'
                  : 'inset-y-0',
          )}
        />
        <span
          aria-hidden="true"
          className={cn(
            'relative z-10 h-2.5 w-2.5 rounded-full transition-colors motion-reduce:transition-none',
            isHighlighted
              ? 'pulse-dot bg-fuchsia-400 shadow-[0_0_10px_rgba(232,121,249,0.75)] motion-reduce:animate-none motion-reduce:shadow-none'
              : dimmed
                ? 'bg-purple-400/30'
                : 'bg-purple-400/55',
          )}
        />
      </div>

      {/* Episode Row Card */}
      <Link
        href={`/anime/${item.anime.id}`}
        className={cn(
          'ax-shine group flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-[background-color,border-color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] sm:gap-3 sm:px-4 sm:py-3 motion-reduce:transition-none',
          isFollowed
            ? 'border-accent/50 bg-[#171727]/95 ring-1 ring-accent/20 hover:border-accent'
            : 'border-white/[0.06] bg-[#141420]/90 hover:border-purple-500/40 hover:bg-[#191928]',
          dimmed && 'opacity-75',
        )}
      >
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              'truncate text-sm font-semibold transition-colors group-hover:text-purple-200 sm:text-[15px] motion-reduce:transition-none',
              dimmed ? 'text-[#d8d4f0]' : 'text-white',
            )}
          >
            {title}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold tracking-wider text-muted/85 uppercase">
            <span>{statusLabel}</span>
            {typeof item.anime.score === 'number' && item.anime.score > 0 && (
              <span className="text-[#f5f3ff] tabular-nums normal-case">
                <span className="text-[#fbbf24]">★</span> {item.anime.score.toFixed(1)}
              </span>
            )}
            <SubDubBadges hasSub={hasSub} hasDub={hasDub} compact />
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {libEntry && <CardStatusBadge status={libEntry.status} iconOnly />}
          <span
            className={cn(
              'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-all sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-xs motion-reduce:transition-none',
              isHighlighted
                ? 'bg-gradient-to-r from-[#7c3aed] to-[#a855f7] text-white shadow-[0_2px_14px_rgba(168,85,247,0.45)] motion-reduce:shadow-none'
                : 'border border-purple-500/20 bg-purple-500/10 text-purple-200/80 group-hover:border-purple-400/40 group-hover:text-white',
            )}
          >
            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
            Episode {item.episode}
          </span>
        </div>
      </Link>
    </div>
  );
});

interface ScheduleTimelineProps {
  dayYmd: string;
  dayFullLabel: string;
  kanji: string;
  entries: TimelineEntry[];
  highlightedIndex: number;
  isToday: boolean;
  nowSec: number;
  followedIds: Set<number>;
  followingOnly: boolean;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onClearFollowing: () => void;
}

export function ScheduleTimeline({
  dayYmd,
  dayFullLabel,
  kanji,
  entries,
  highlightedIndex,
  isToday,
  nowSec,
  followedIds,
  followingOnly,
  loading,
  error,
  onRetry,
  onClearFollowing,
}: ScheduleTimelineProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const highlightedRowRef = useRef<HTMLDivElement | null>(null);

  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);
  const [nowBtnDirection, setNowBtnDirection] = useState<'up' | 'down' | null>(null);

  const programmaticRef = useRef(false);
  const programmaticTimerRef = useRef<number | null>(null);
  const autoFollowPausedRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);
  const pointerActiveRef = useRef(false);
  const hasInitialScrolledTodayRef = useRef(false);
  const prevDayYmdRef = useRef(dayYmd);
  const prevHighlightedIndexRef = useRef(highlightedIndex);

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const updateScrollFades = useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      setCanScrollUp(false);
      setCanScrollDown(false);
      return;
    }
    const { scrollTop, scrollHeight, clientHeight } = el;
    setCanScrollUp(scrollTop > 6);
    setCanScrollDown(scrollTop + clientHeight < scrollHeight - 6);
  }, []);

  const scrollToHighlighted = useCallback((behavior: ScrollBehavior) => {
    const container = scrollRef.current;
    const row = highlightedRowRef.current;
    if (!container || !row) return;

    const effectiveBehavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : behavior;
    const rowTop = row.offsetTop;
    const targetTop = Math.max(0, rowTop - Math.floor(container.clientHeight / 3));

    programmaticRef.current = true;
    if (programmaticTimerRef.current !== null) {
      window.clearTimeout(programmaticTimerRef.current);
    }
    programmaticTimerRef.current = window.setTimeout(() => {
      programmaticRef.current = false;
    }, effectiveBehavior === 'smooth' ? 650 : 120);

    container.scrollTo({ top: targetTop, behavior: effectiveBehavior });
  }, []);

  const pauseAutoFollowFor8s = useCallback(() => {
    autoFollowPausedRef.current = true;
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
    }
    resumeTimerRef.current = window.setTimeout(() => {
      autoFollowPausedRef.current = false;
    }, 8000);
  }, []);

  // Scroll listener (passive) + ResizeObserver for top/bottom edge fades
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const rafId = window.requestAnimationFrame(updateScrollFades);

    const onScroll = () => {
      updateScrollFades();
      if (!programmaticRef.current) {
        pauseAutoFollowFor8s();
      }
    };

    const onScrollEnd = () => {
      programmaticRef.current = false;
      if (programmaticTimerRef.current !== null) {
        window.clearTimeout(programmaticTimerRef.current);
        programmaticTimerRef.current = null;
      }
    };

    const onPointerDown = () => {
      pointerActiveRef.current = true;
    };
    const onPointerUp = () => {
      pointerActiveRef.current = false;
    };
    const onUserIntent = () => {
      pauseAutoFollowFor8s();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'ArrowDown' ||
        e.key === 'ArrowUp' ||
        e.key === 'PageDown' ||
        e.key === 'PageUp' ||
        e.key === 'Home' ||
        e.key === 'End' ||
        e.key === ' '
      ) {
        pauseAutoFollowFor8s();
      }
    };

    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('scrollend', onScrollEnd, { passive: true });
    el.addEventListener('wheel', onUserIntent, { passive: true });
    el.addEventListener('touchstart', onPointerDown, { passive: true });
    el.addEventListener('touchmove', onUserIntent, { passive: true });
    el.addEventListener('touchend', onPointerUp, { passive: true });
    el.addEventListener('touchcancel', onPointerUp, { passive: true });
    el.addEventListener('pointerdown', onPointerDown, { passive: true });
    el.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerup', onPointerUp, { passive: true });

    const ro = new ResizeObserver(updateScrollFades);
    ro.observe(el);

    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('scrollend', onScrollEnd);
      el.removeEventListener('wheel', onUserIntent);
      el.removeEventListener('touchstart', onPointerDown);
      el.removeEventListener('touchmove', onUserIntent);
      el.removeEventListener('touchend', onPointerUp);
      el.removeEventListener('touchcancel', onPointerUp);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerup', onPointerUp);
      ro.disconnect();
    };
  }, [updateScrollFades, pauseAutoFollowFor8s, entries.length, dayYmd]);

  // Auto-follow on first load of today, day switch, or highlightedIndex advance
  useEffect(() => {
    const dayChanged = prevDayYmdRef.current !== dayYmd;
    const indexChanged = prevHighlightedIndexRef.current !== highlightedIndex;
    prevDayYmdRef.current = dayYmd;
    prevHighlightedIndexRef.current = highlightedIndex;

    if (!isToday) {
      if (dayChanged && scrollRef.current) {
        scrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
      }
      return;
    }

    if (highlightedIndex < 0) return;

    if (!hasInitialScrolledTodayRef.current) {
      hasInitialScrolledTodayRef.current = true;
      const raf = window.requestAnimationFrame(() => scrollToHighlighted('auto'));
      return () => window.cancelAnimationFrame(raf);
    }

    if (dayChanged) {
      autoFollowPausedRef.current = false;
      const raf = window.requestAnimationFrame(() => scrollToHighlighted('smooth'));
      return () => window.cancelAnimationFrame(raf);
    }

    if (indexChanged && !autoFollowPausedRef.current && !pointerActiveRef.current) {
      const raf = window.requestAnimationFrame(() => scrollToHighlighted('smooth'));
      return () => window.cancelAnimationFrame(raf);
    }
  }, [dayYmd, isToday, highlightedIndex, scrollToHighlighted]);

  // IntersectionObserver for "Now" pill visibility & direction
  useEffect(() => {
    const root = scrollRef.current;
    const target = highlightedRowRef.current;
    if (!isToday || highlightedIndex < 0 || !root || !target) {
      const id = window.setTimeout(() => setNowBtnDirection(null), 0);
      return () => window.clearTimeout(id);
    }

    const observer = new IntersectionObserver(
      (obsEntries) => {
        const entry = obsEntries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          setNowBtnDirection(null);
        } else {
          const rootRect = root.getBoundingClientRect();
          const targetRect = target.getBoundingClientRect();
          setNowBtnDirection(targetRect.top < rootRect.top ? 'up' : 'down');
        }
      },
      { root, threshold: 0.25 },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [isToday, highlightedIndex, dayYmd, entries.length]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
      if (programmaticTimerRef.current !== null) window.clearTimeout(programmaticTimerRef.current);
    };
  }, []);

  const handleNowClick = () => {
    autoFollowPausedRef.current = false;
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    scrollToHighlighted('smooth');
  };

  return (
    <div className="relative px-4 py-5 sm:px-6 sm:py-6">
      {/* Large Background Kanji Watermark for Selected Day */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-4 right-6 select-none font-heading text-[160px] font-bold leading-none text-purple-500/[0.04] sm:text-[220px]"
      >
        {kanji}
      </div>

      {loading ? (
        <div className="h-[440px] space-y-3 overflow-hidden sm:h-[520px]">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-16 w-full animate-pulse rounded-xl bg-white/[0.04]"
            />
          ))}
        </div>
      ) : error ? (
        <div className="flex min-h-[320px] items-center justify-center">
          <div className="w-full space-y-3">
            <SectionError
              title="Schedule Unavailable"
              message="Could not load the airing schedule right now."
            />
            <div className="flex justify-center">
              <button
                type="button"
                onClick={onRetry}
                className="rounded-xl border border-purple-500/40 bg-purple-500/10 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-purple-500/20 cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        </div>
      ) : entries.length === 0 ? (
        <div className="min-h-[280px]">
          <EmptyState
            icon={CalendarDays}
            title="No scheduled anime"
            message={
              followingOnly
                ? 'None of your followed anime air on this day.'
                : 'No airing broadcasts found for this day.'
            }
            actionLabel={followingOnly ? 'Show all anime' : undefined}
            onAction={followingOnly ? onClearFollowing : undefined}
          />
        </div>
      ) : (
        <div className="relative">
          {/* Top Edge Fade */}
          <div
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-x-0 top-0 z-10 h-8 bg-gradient-to-b from-[#0b0b12] to-transparent transition-opacity duration-200 motion-reduce:transition-none',
              canScrollUp ? 'opacity-100' : 'opacity-0',
            )}
          />

          {/* Scrollable Timeline Region */}
          <div
            ref={scrollRef}
            tabIndex={0}
            role="region"
            aria-label={`Episodes for ${dayFullLabel}`}
            className="ax-schedule-scroll relative max-h-[440px] overflow-y-auto pr-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] sm:max-h-[520px]"
          >
            <div className="space-y-3 py-1">
              {entries.map((item, idx) => {
                const isHighlighted = idx === highlightedIndex;
                const isAired = item.airingAt <= nowSec;

                return (
                  <TimelineRow
                    key={`${item.anime.id}-${item.episode}-${item.airingAt}`}
                    item={item}
                    isFirst={idx === 0}
                    isLast={idx === entries.length - 1}
                    isToday={isToday}
                    isAired={isAired}
                    isHighlighted={isHighlighted}
                    isFollowed={followedIds.has(item.anime.id)}
                    setRowRef={
                      isHighlighted
                        ? (el) => {
                            highlightedRowRef.current = el;
                          }
                        : NOOP_REF
                    }
                  />
                );
              })}
            </div>
          </div>

          {/* Bottom Edge Fade */}
          <div
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-x-0 bottom-0 z-10 h-10 bg-gradient-to-t from-[#0b0b12] to-transparent transition-opacity duration-200 motion-reduce:transition-none',
              canScrollDown ? 'opacity-100' : 'opacity-0',
            )}
          />

          {/* "Now" Pill Button (only on Today when glowing row is outside viewport) */}
          {isToday && nowBtnDirection && (
            <div
              className={cn(
                'pointer-events-none absolute left-1/2 z-20 -translate-x-1/2',
                nowBtnDirection === 'up' ? 'top-2.5' : 'bottom-2.5',
              )}
            >
              <button
                type="button"
                onClick={handleNowClick}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-purple-400/60 bg-[#1a152e]/95 px-3.5 py-1.5 font-heading text-xs font-semibold text-white shadow-[0_4px_18px_rgba(124,58,237,0.45)] backdrop-blur-md transition-colors hover:border-fuchsia-400 hover:bg-[#251d42] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] cursor-pointer"
              >
                {nowBtnDirection === 'up' ? (
                  <ArrowUp className="h-3.5 w-3.5 text-fuchsia-300" aria-hidden="true" />
                ) : (
                  <ArrowDown className="h-3.5 w-3.5 text-fuchsia-300" aria-hidden="true" />
                )}
                <span>Now</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const NOOP_REF = () => {};
