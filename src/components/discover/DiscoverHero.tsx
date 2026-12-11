'use client';

import { X } from 'lucide-react';
import { PageHero } from '@/components/ui/PageHero';
import type { DiscoverPaginationMode } from '@/lib/anilist/discover';

interface DiscoverHeroProps {
  q?: string;
  activeTab?: 'anime' | 'studios' | 'creators';
  isShuffle?: boolean;
  mode?: DiscoverPaginationMode;
  currentPage?: number;
  totalCount?: number;
  itemCount: number;
  loading?: boolean;
  onClearQuery?: () => void;
}

export function DiscoverHero({
  q,
  activeTab = 'anime',
  isShuffle = true,
  mode = 'shuffle',
  currentPage = 1,
  totalCount,
  itemCount,
  loading = false,
  onClearQuery,
}: DiscoverHeroProps) {
  const title = activeTab === 'anime' && q ? `Results for “${q}”` : 'Explore';

  const subtitle =
    activeTab !== 'anime' ? (
      'Find the studios and creators behind the anime you love.'
    ) : loading ? (
      'Finding matching anime…'
    ) : q ? (
    mode === 'exact' && typeof totalCount === 'number' ? (
      <>
        <b className="font-semibold text-[var(--ax-accent)]">{totalCount}</b>{' '}
        matching anime across all formats.
      </>
    ) : (
      <>
        Showing page{' '}
        <b className="font-semibold text-[var(--ax-accent)]">{currentPage}</b> of matching anime
        across all formats.
      </>
    )
  ) : isShuffle ? (
    <>
      <b className="font-semibold text-[var(--ax-accent)]">{itemCount}</b>{' '}
      hand-picked aired anime. Filter, search, or shuffle for a fresh set.
    </>
  ) : mode === 'exact' && typeof totalCount === 'number' ? (
    <>
      <b className="font-semibold text-[var(--ax-accent)]">{totalCount}</b>{' '}
      matching aired anime.
    </>
  ) : (
    <>
      Showing page{' '}
      <b className="font-semibold text-[var(--ax-accent)]">{currentPage}</b> of matching aired
      anime.
    </>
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
