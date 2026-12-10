'use client';

import { X } from 'lucide-react';
import { PageHero } from '@/components/ui/PageHero';

interface DiscoverHeroProps {
  q?: string;
  isShuffle?: boolean;
  itemCount: number;
  onClearQuery?: () => void;
}

export function DiscoverHero({
  q,
  isShuffle = true,
  itemCount,
  onClearQuery,
}: DiscoverHeroProps) {
  const title = q ? `Results for “${q}”` : 'Discover';

  const subtitle = q ? (
    'Showing matching released anime across all formats.'
  ) : isShuffle ? (
    <>
      <b className="font-semibold text-[var(--ax-accent)]">{itemCount}</b>{' '}
      hand-picked aired anime. Filter, search, or shuffle for a fresh set.
    </>
  ) : (
    'Browse and filter aired anime across seasons, genres, formats, and scores.'
  );

  const rightSlot =
    q && onClearQuery ? (
      <button
        type="button"
        onClick={onClearQuery}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--ax-line)] bg-[#0d0d15] px-3.5 text-xs font-medium text-[var(--ax-text)] transition-colors hover:border-[var(--ax-violet)] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c4b5fd] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0f] cursor-pointer"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Clear search</span>
      </button>
    ) : null;

  return (
    <PageHero
      title={title}
      subtitle={subtitle}
      kanji="新"
      rightSlot={rightSlot}
    />
  );
}
