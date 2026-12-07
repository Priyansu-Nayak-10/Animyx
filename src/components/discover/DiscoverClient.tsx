'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Compass } from 'lucide-react';
import type { AniListPageInfo, Anime } from '@/lib/anilist/types';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { AnimeCardSkeleton } from '@/components/ui/Skeletons';
import { FilterPanel, type DiscoverFilterValues } from './FilterPanel';
import { SearchBar } from './SearchBar';

interface DiscoverClientProps {
  initialItems: Anime[];
  initialPagination: AniListPageInfo;
  genres: string[];
  initialValues: DiscoverFilterValues;
}

export function DiscoverClient({
  initialItems,
  initialPagination,
  genres,
  initialValues,
}: DiscoverClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [items, setItems] = useState<Anime[]>(initialItems);
  const [pagination, setPagination] = useState<AniListPageInfo>(initialPagination);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const values: DiscoverFilterValues = {
    q: searchParams.get('q') ?? initialValues.q,
    genres: searchParams.get('genres') ?? initialValues.genres,
    year: searchParams.get('year') ?? initialValues.year,
    season: searchParams.get('season') ?? initialValues.season,
    type: searchParams.get('type') ?? initialValues.type,
    status: searchParams.get('status') ?? initialValues.status,
    min_score: searchParams.get('min_score') ?? initialValues.min_score,
    order_by: searchParams.get('order_by') ?? initialValues.order_by,
  };

  const fetchFiltered = useCallback(async (qsString: string, append = false) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/anilist/search?${qsString}`);
      if (!res.ok) throw new Error('Failed to load results');
      const json = (await res.json()) as { data: Anime[]; pagination: AniListPageInfo };
      setItems((prev) => (append ? [...prev, ...(json.data ?? [])] : (json.data ?? [])));
      setPagination(
        json.pagination ?? { total: 0, lastPage: 1, hasNextPage: false, currentPage: 1, perPage: 24 },
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch anime');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  // Re-fetch via /api/anilist/search when URL query string changes after mount
  const qsString = searchParams.toString();
  useEffect(() => {
    void fetchFiltered(qsString || 'order_by=members', false);
  }, [qsString, fetchFiltered]);

  const handleFilterChange = (key: keyof DiscoverFilterValues, value: string) => {
    const next = new URLSearchParams(searchParams.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/discover?${next.toString()}`, { scroll: false });
  };

  const handleReset = () => {
    router.replace('/discover', { scroll: false });
  };

  const handleLoadMore = () => {
    const nextPage = (pagination.currentPage || 1) + 1;
    const next = new URLSearchParams(searchParams.toString());
    next.set('page', String(nextPage));
    void fetchFiltered(next.toString(), true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#F2F2F7]">Discover</h1>
          <p className="text-sm text-[#9A9AB0]">Search and filter anime across seasons, genres, and scores.</p>
        </div>
        <div className="md:hidden">
          <SearchBar placeholder="Filter by title..." />
        </div>
      </div>

      <FilterPanel
        values={values}
        genres={genres}
        onApplyFilter={handleFilterChange}
        onReset={handleReset}
      />

      {error ? (
        <div className="rounded-2xl border border-[#F87171]/30 bg-[#14141C] p-8 text-center">
          <p className="text-sm text-[#F87171]">{error}</p>
          <button
            type="button"
            onClick={() => void fetchFiltered(qsString || 'order_by=members', false)}
            className="accent-gradient mt-4 min-h-11 rounded-xl px-5 text-sm font-semibold text-white cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <AnimeCardSkeleton key={i} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="flex min-h-[40vh] flex-col items-center justify-center rounded-2xl border border-dashed border-[#2A2A38] bg-[#14141C] p-8 text-center">
          <Compass className="mb-3 h-8 w-8 text-[#9A9AB0]" aria-hidden="true" />
          <h2 className="font-heading text-lg font-semibold text-[#F2F2F7]">No anime matched</h2>
          <p className="mt-1 text-sm text-[#9A9AB0]">Try adjusting your filters or clearing your search.</p>
          <button
            type="button"
            onClick={handleReset}
            className="mt-4 min-h-11 rounded-xl border border-[#2A2A38] bg-[#1C1C27] px-4 text-sm font-medium text-[#F2F2F7] cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {items.map((anime, idx) => (
              <AnimeCard key={`${anime.id}-${idx}`} anime={anime} index={idx} />
            ))}
          </div>

          {pagination.hasNextPage && (
            <div className="flex justify-center pt-4">
              <button
                type="button"
                disabled={loadingMore}
                onClick={handleLoadMore}
                className="min-h-11 rounded-xl border border-[#2A2A38] bg-[#1C1C27] px-6 text-sm font-semibold text-[#F2F2F7] transition-colors hover:border-[#A78BFA]/50 disabled:opacity-50 cursor-pointer"
              >
                {loadingMore ? 'Loading more...' : 'Load more'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
