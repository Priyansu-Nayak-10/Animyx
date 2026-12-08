'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import type { AniListPageInfo, Anime } from '@/lib/anilist/types';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterPanel, type DiscoverFilterValues } from './FilterPanel';
import { Paginator } from './Paginator';

interface SearchResultsClientProps {
  initialItems: Anime[];
  initialPagination: AniListPageInfo;
  genres: string[];
  initialValues: DiscoverFilterValues;
  correctedQuery?: string;
}

export function SearchResultsClient({
  initialItems,
  initialPagination,
  genres,
  initialValues,
  correctedQuery,
}: SearchResultsClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [queryText, setQueryText] = useState(initialValues.q);

  const pushSearchUrl = (next: URLSearchParams) => {
    router.push(`/search?${next.toString()}`, { scroll: false });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams(searchParams.toString());
    const trimmed = queryText.trim();
    if (trimmed) next.set('q', trimmed);
    else next.delete('q');
    next.delete('no_correct');
    next.set('page', '1');
    pushSearchUrl(next);
  };

  const handleFilterChange = (key: keyof DiscoverFilterValues, value: string) => {
    const next = new URLSearchParams(searchParams.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.set('page', '1');
    pushSearchUrl(next);
  };

  const handleReset = () => {
    const q = queryText.trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : '/search', { scroll: false });
  };

  const handlePageChange = (nextPage: number) => {
    const next = new URLSearchParams(searchParams.toString());
    next.set('page', String(nextPage));
    router.push(`/search?${next.toString()}`);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-heading text-2xl font-bold text-text sm:text-3xl">
          {correctedQuery
            ? `Showing results for “${correctedQuery}”`
            : initialValues.q
              ? `Search results for “${initialValues.q}”`
              : 'Search anime'}
        </h1>
        {correctedQuery && initialValues.q ? (
          <p className="text-sm text-muted">
            Search instead for{' '}
            <Link
              href={`/search?q=${encodeURIComponent(initialValues.q)}&no_correct=1`}
              className="font-medium text-accent hover:underline"
            >
              &ldquo;{initialValues.q}&rdquo;
            </Link>
            {' · '}
            {initialPagination.total.toLocaleString()} matches
          </p>
        ) : (
          <p className="text-sm text-muted">
            Searching all released anime on AniList ({initialPagination.total.toLocaleString()} matches).
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 sm:flex-row">
        <div className="relative flex-1 max-w-xl">
          <Search className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search by English, romaji, or native title..."
            aria-label="Search anime"
            className="h-11 w-full rounded-[11px] border border-input-border bg-input-bg pr-4 pl-10 text-sm text-text placeholder:text-muted/70"
          />
        </div>
        <button
          type="submit"
          className="accent-gradient min-h-11 rounded-[11px] px-5 text-sm font-semibold text-white cursor-pointer"
        >
          Search
        </button>
      </form>

      <FilterPanel
        values={initialValues}
        genres={genres}
        onApplyFilter={handleFilterChange}
        onReset={handleReset}
      />

      {initialItems.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No released anime found"
          message="Try another title or clear your active filters."
          actionLabel="Clear filters"
          onAction={handleReset}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-[14px] sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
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
