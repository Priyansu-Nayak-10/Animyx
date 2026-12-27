'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { WatchOrderItem } from '@/lib/anilist/watchOrder';
import type { FuzzyDate } from '@/lib/anilist/types';
import { useLibrary, type DubWatchEntry, type LibraryEntry } from '@/components/providers/LibraryProvider';
import { useDubStatus } from '@/lib/dubs/useDubStatus';
import { CardStatusBadge, SubDubBadges, hasAnimeReleasedEpisode } from '@/components/ui/CardStatusBadge';
import { cn } from '@/lib/utils';

function WatchOrderItemRow({
  item,
  idx,
  isCurrent,
  releaseLabel,
  entry,
  dubWatch,
}: {
  item: WatchOrderItem;
  idx: number;
  isCurrent: boolean;
  releaseLabel: string;
  entry: LibraryEntry | undefined;
  dubWatch: DubWatchEntry | undefined;
}) {
  const dubStatus = useDubStatus(item.malId);
  const hasSub = hasAnimeReleasedEpisode({ status: item.status });
  const hasDub = dubStatus === 'full' || dubStatus === 'partial';

  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-[14px] border p-2.5 transition-all',
        isCurrent
          ? 'border-[#a855f7] bg-[#17102b] shadow-[0_0_18px_rgba(192,38,211,0.28)]'
          : 'border-[rgba(196,181,253,0.12)] bg-[#0f0f18] hover:translate-x-1 hover:border-[rgba(124,58,237,0.5)]',
      )}
    >
      <span
        className={cn(
          'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums',
          isCurrent
            ? 'bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-white'
            : 'bg-[#191927] text-[#a9a5c4]',
        )}
      >
        {idx + 1}
      </span>
      <div
        className="relative aspect-[2/3] w-10 shrink-0 overflow-hidden bg-[#191927]"
        style={{
          clipPath:
            'polygon(0 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%)',
        }}
      >
        {item.image && (
          <Image
            src={item.image}
            alt=""
            fill
            unoptimized
            sizes="40px"
            className="object-cover"
          />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[#f5f3ff]">
            {item.title}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#a9a5c4]">
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                isCurrent
                  ? 'bg-[#a855f7]/25 text-[#e9d5ff]'
                  : 'border border-[rgba(124,58,237,0.36)] bg-[rgba(124,58,237,0.16)] text-[#c4b5fd]',
              )}
            >
              {isCurrent ? 'Current' : item.relationLabel}
            </span>
            {typeof item.score === 'number' && item.score > 0 && (
              <span className="font-semibold text-[#f5f3ff] tabular-nums">
                <span className="text-[#fbbf24]">★</span> {item.score.toFixed(1)}
              </span>
            )}
            {item.format && <span>{item.format === 'TV_SHORT' ? 'TV Short' : item.format}</span>}
            {item.episodes && (
              <span className="tabular-nums">· {item.episodes} eps</span>
            )}
            <span className="tabular-nums">· {releaseLabel}</span>
          </div>
        </div>
        {(entry || dubWatch || hasSub || hasDub) && (
          <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0 sm:justify-end">
            <SubDubBadges hasSub={hasSub} hasDub={hasDub} compact />
            {entry && <CardStatusBadge status={entry.status} />}
            {dubWatch && <CardStatusBadge status="waiting_for_dub" />}
          </div>
        )}
      </div>
    </div>
  );
}

const DESKTOP_SCROLL_THRESHOLD = 4;
const MOBILE_WINDOW_SIZE = 4;

export function getMobileWatchOrderWindow(
  total: number,
  currentIndex: number,
  windowSize = MOBILE_WINDOW_SIZE,
): { start: number; end: number } {
  if (total <= windowSize) {
    return { start: 0, end: total };
  }
  if (currentIndex < 0) {
    return { start: 0, end: windowSize };
  }
  const beforeCount = Math.floor((windowSize - 1) / 2);
  const start = Math.max(0, Math.min(currentIndex - beforeCount, total - windowSize));
  const end = Math.min(total, start + windowSize);
  return { start, end };
}

interface WatchOrderSectionProps {
  watchOrder: WatchOrderItem[];
  currentAnimeId: number;
  cardSurfaceClass: string;
  headingClass: string;
  formatFuzzyRelease: (
    date: FuzzyDate | null,
    yearFallback: number | null,
  ) => string;
}

export function WatchOrderSection({
  watchOrder,
  currentAnimeId,
  cardSurfaceClass,
  headingClass,
  formatFuzzyRelease,
}: WatchOrderSectionProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);
  const [desktopMaxHeight, setDesktopMaxHeight] = useState<number | null>(null);
  const { user, entries, dubWatches } = useLibrary();

  const scrollBoxRef = useRef<HTMLOListElement>(null);
  const currentRowRef = useRef<HTMLLIElement>(null);

  const needsDesktopScroll = watchOrder.length > DESKTOP_SCROLL_THRESHOLD;
  const needsMobileToggle = watchOrder.length > MOBILE_WINDOW_SIZE;
  const currentIndex = watchOrder.findIndex((item) => item.id === currentAnimeId);
  const mobileWindow = getMobileWatchOrderWindow(watchOrder.length, currentIndex);
  const completedCount = user
    ? watchOrder.reduce(
        (count, item) => (entries.get(item.id)?.status === 'completed' ? count + 1 : count),
        0,
      )
    : 0;

  const updateScrollFades = useCallback(() => {
    const el = scrollBoxRef.current;
    if (!el || !needsDesktopScroll) {
      setCanScrollUp(false);
      setCanScrollDown(false);
      return;
    }
    const hasOverflow = el.scrollHeight - el.clientHeight > 4;
    if (!hasOverflow) {
      setCanScrollUp(false);
      setCanScrollDown(false);
      return;
    }
    setCanScrollUp(el.scrollTop > 4);
    setCanScrollDown(el.scrollTop + el.clientHeight < el.scrollHeight - 4);
  }, [needsDesktopScroll]);

  // Measure exact 4-entry height on desktop/tablet and scroll current anime to 2nd from top
  useEffect(() => {
    const container = scrollBoxRef.current;
    const currentRow = currentRowRef.current;
    if (!container || !needsDesktopScroll) return;

    const measureAndPosition = () => {
      const items = container.children;
      if (items.length >= DESKTOP_SCROLL_THRESHOLD) {
        const first = items[0] as HTMLElement;
        const fourth = items[DESKTOP_SCROLL_THRESHOLD - 1] as HTMLElement;
        const exactHeight = fourth.offsetTop + fourth.offsetHeight - first.offsetTop;
        if (exactHeight > 0) {
          setDesktopMaxHeight(exactHeight);
        }
      }
    };

    const raf = window.requestAnimationFrame(() => {
      measureAndPosition();
      window.requestAnimationFrame(() => {
        if (currentRow && container.scrollHeight > container.clientHeight) {
          const items = container.children;
          const prevRow =
            currentIndex > 0 ? (items[currentIndex - 1] as HTMLElement | undefined) : undefined;
          const targetRow = prevRow ?? currentRow;
          const targetTop = targetRow.offsetTop - container.offsetTop;
          const maxTop = container.scrollHeight - container.clientHeight;
          container.scrollTop = Math.max(0, Math.min(targetTop, maxTop));
        }
        updateScrollFades();
      });
    });

    const onResize = () => {
      measureAndPosition();
      updateScrollFades();
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, [currentAnimeId, currentIndex, needsDesktopScroll, updateScrollFades]);

  if (watchOrder.length <= 1) return null;

  return (
    <section className={cardSurfaceClass}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <h2 className={headingClass}>Watch order (by release date)</h2>
        <div className="flex items-center gap-2 text-xs font-medium text-[#7a76a0] tabular-nums">
          <span>{watchOrder.length} entries</span>
          {user && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400">
                {completedCount} of {watchOrder.length} completed
              </span>
            </>
          )}
        </div>
      </div>

      <div className="relative">
        {/* Top soft fade when scrolled down on desktop/tablet */}
        {needsDesktopScroll && canScrollUp && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-10 hidden h-8 bg-gradient-to-b from-[#13131c] to-transparent md:block"
          />
        )}

        <ol
          ref={scrollBoxRef}
          tabIndex={needsDesktopScroll ? 0 : undefined}
          aria-label="Watch order list"
          onScroll={updateScrollFades}
          style={
            needsDesktopScroll && desktopMaxHeight
              ? ({ '--wo-max-h': `${desktopMaxHeight}px` } as CSSProperties)
              : undefined
          }
          className={cn(
            'space-y-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]',
            needsDesktopScroll &&
              (desktopMaxHeight
                ? 'md:ax-schedule-scroll md:max-h-[var(--wo-max-h)] md:overflow-y-auto md:pr-1.5'
                : 'md:ax-schedule-scroll md:max-h-[364px] md:overflow-y-auto md:pr-1.5'),
          )}
        >
          {watchOrder.map((item, idx) => {
            const isCurrent = item.id === currentAnimeId;
            const inMobileWindow =
              mobileExpanded ||
              !needsMobileToggle ||
              (idx >= mobileWindow.start && idx < mobileWindow.end);
            const releaseLabel = formatFuzzyRelease(item.startDate, item.year);
            const entry = user ? entries.get(item.id) : undefined;
            const dubWatch = user ? dubWatches.get(item.id) : undefined;

            const rowContent = (
              <WatchOrderItemRow
                item={item}
                idx={idx}
                isCurrent={isCurrent}
                releaseLabel={releaseLabel}
                entry={entry}
                dubWatch={dubWatch}
              />
            );

            return (
              <li
                key={item.id}
                ref={isCurrent ? currentRowRef : undefined}
                className={inMobileWindow ? undefined : 'hidden md:block'}
              >
                {isCurrent ? (
                  <div aria-current="page">{rowContent}</div>
                ) : (
                  <Link
                    href={`/anime/${item.id}`}
                    className="block rounded-[14px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]"
                  >
                    {rowContent}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>

        {/* Bottom soft fade when more entries exist below on desktop/tablet */}
        {needsDesktopScroll && canScrollDown && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 hidden h-10 bg-gradient-to-t from-[#13131c] to-transparent md:block"
          />
        )}
      </div>

      {/* Mobile Show all / Show less toggle */}
      {needsMobileToggle && (
        <button
          type="button"
          aria-expanded={mobileExpanded}
          onClick={() => setMobileExpanded((prev) => !prev)}
          className="mt-3 flex h-10 w-full items-center justify-center rounded-xl border border-[rgba(196,181,253,0.16)] bg-[#191927] text-xs font-semibold text-[#c4b5fd] transition-colors hover:border-[#7c3aed] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] md:hidden cursor-pointer"
        >
          {mobileExpanded ? 'Show less' : `Show all ${watchOrder.length}`}
        </button>
      )}
    </section>
  );
}
