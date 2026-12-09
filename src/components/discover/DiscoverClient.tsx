'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Compass, Shuffle, X } from 'lucide-react';
import type { AniListPageInfo, Anime } from '@/lib/anilist/types';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { FilterPanel, type DiscoverFilterValues } from './FilterPanel';
import { Paginator } from './Paginator';

interface DiscoverClientProps {
  initialItems: Anime[];
  initialPagination: AniListPageInfo;
  genres: string[];
  initialValues: DiscoverFilterValues;
  initialSeed?: string;
  isShuffle?: boolean;
  error?: string | null;
}

function makeSeed(): string {
  return Math.random().toString(36).slice(2, 8);
}

export function DiscoverClient({
  initialItems,
  initialPagination,
  genres,
  initialValues,
  initialSeed,
  isShuffle = true,
  error = null,
}: DiscoverClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Persist initial random seed in URL on fresh visit so back/forward & refresh keep the same shuffle
  useEffect(() => {
    if (isShuffle && initialSeed && !searchParams.get('seed')) {
      const next = new URLSearchParams(searchParams.toString());
      next.set('seed', initialSeed);
      router.replace(`/discover?${next.toString()}`, { scroll: false });
    }
  }, [isShuffle, initialSeed, searchParams, router]);

  const handleFilterChange = (key: keyof DiscoverFilterValues, value: string) => {
    const next = new URLSearchParams(searchParams.toString());
    if (value) next.set(key, value);
    else next.delete(key);

    if (key === 'order_by' && value && value !== 'shuffle') {
      next.delete('seed');
    } else if (key === 'order_by' && value === 'shuffle') {
      next.set('seed', makeSeed());
    }
    next.set('page', '1');
    router.push(`/discover?${next.toString()}`, { scroll: false });
  };

  const handleReset = () => {
    router.push(`/discover?seed=${makeSeed()}`, { scroll: false });
  };

  const handleShuffleAgain = () => {
    const next = new URLSearchParams(searchParams.toString());
    next.set('order_by', 'shuffle');
    next.set('seed', makeSeed());
    next.set('page', '1');
    router.push(`/discover?${next.toString()}`, { scroll: false });
  };

  const handlePageChange = (nextPage: number) => {
    const next = new URLSearchParams(searchParams.toString());
    next.set('page', String(nextPage));
    if (isShuffle && initialSeed && !next.get('seed')) {
      next.set('seed', initialSeed);
    }
    router.push(`/discover?${next.toString()}`);
  };

  const clearQuery = () => {
    const next = new URLSearchParams(searchParams.toString());
    next.delete('q');
    next.set('page', '1');
    router.push(`/discover?${next.toString()}`, { scroll: false });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-heading text-2xl font-bold text-text sm:text-3xl">
            {initialValues.q ? `Results for “${initialValues.q}”` : 'Discover'}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <p>
              {initialValues.q
                ? 'Showing matching released anime across all formats.'
                : 'Browse and filter anime across seasons, genres, formats, and scores.'}
            </p>
            {initialValues.q && (
              <button
                type="button"
                onClick={clearQuery}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-elevated px-2.5 py-0.5 text-xs font-medium text-text transition-colors hover:border-accent/60 hover:text-accent cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden="true" />
                Clear search
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleShuffleAgain}
          className="inline-flex min-h-11 items-center gap-2 rounded-[11px] border border-border bg-card px-4 text-xs font-semibold text-text transition-colors hover:border-accent/60 hover:text-accent cursor-pointer"
        >
          <Shuffle className="h-4 w-4" aria-hidden="true" />
          <span>Shuffle again</span>
        </button>
      </div>

      <FilterPanel
        values={initialValues}
        genres={genres}
        onApplyFilter={handleFilterChange}
        onReset={handleReset}
      />

      {error ? (
        <ErrorState
          title="Can't reach the anime service right now"
          message={error}
          onRetry={() => router.refresh()}
        />
      ) : initialItems.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No anime matched"
          message="Try adjusting your filters or shuffling again."
          actionLabel="Reset filters"
          onAction={handleReset}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-[14px] sm:grid-cols-3 lg:grid-cols-6">
            {initialItems.map((anime, idx) => (
              <AnimeCard key={`${anime.id}-${idx}`} anime={anime} index={idx} compact />
            ))}
          </div>

          <Paginator
            currentPage={initialPagination.currentPage}
            lastPage={initialPagination.lastPage}
            hasNextPage={initialPagination.hasNextPage}
            onPageChange={handlePageChange}
          />
        </>
      )}
    </div>
  );
}
