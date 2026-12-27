'use client';

import { useRef, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import { getPreferredScrollBehavior } from '@/lib/utils';
import { AnimeCard } from '@/components/anime/AnimeCard';

interface HorizontalAnimeRowProps {
  items: Anime[];
  showRank?: boolean;
  rankStart?: number;
}

export function HorizontalAnimeRow({
  items,
  showRank = false,
  rankStart = 1,
}: HorizontalAnimeRowProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  const scrollByAmount = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 560, behavior: getPreferredScrollBehavior() });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      scrollByAmount(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      scrollByAmount(-1);
    }
  };

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted">
        No anime available right now.
      </div>
    );
  }

  return (
    <div className="group/row relative">
      {/* Edge fade masks (desktop) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden w-8 bg-gradient-to-r from-bg to-transparent md:block"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 z-10 hidden w-8 bg-gradient-to-l from-bg to-transparent md:block"
      />

      {/* Hover prev/next arrow buttons on desktop */}
      <button
        type="button"
        aria-label="Scroll left"
        onClick={() => scrollByAmount(-1)}
        className="absolute top-[38%] left-2 z-20 hidden min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-bg/90 text-text opacity-0 shadow-lg backdrop-blur-md transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100 hover:border-accent hover:text-accent md:flex cursor-pointer"
      >
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      </button>

      <button
        type="button"
        aria-label="Scroll right"
        onClick={() => scrollByAmount(1)}
        className="absolute top-[38%] right-2 z-20 hidden min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-bg/90 text-text opacity-0 shadow-lg backdrop-blur-md transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100 hover:border-accent hover:text-accent md:flex cursor-pointer"
      >
        <ChevronRight className="h-5 w-5" aria-hidden="true" />
      </button>

      <div
        ref={scrollerRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        aria-label="Anime horizontal list"
        className="no-scrollbar flex snap-x snap-mandatory gap-[14px] overflow-x-auto py-5 -my-5 focus-visible:outline-2 focus-visible:outline-accent"
      >
        {items.map((anime, idx) => (
          <div key={anime.id} className="w-[176px] shrink-0 snap-start">
            <AnimeCard
              anime={anime}
              index={idx}
              rankBadge={showRank ? rankStart + idx : undefined}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
