import { Suspense } from 'react';
import { getAnimeGenres } from '@/lib/anilist/client';
import { searchReleasedAnimeWithCorrection } from '@/lib/anilist/searchTypo';
import { SearchResultsClient } from '@/components/discover/SearchResultsClient';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { SectionError } from '@/components/ui/SectionError';

interface SearchPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function readParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
}

async function SearchResultsSection({
  sp,
}: {
  sp: Record<string, string | string[] | undefined>;
}) {
  const page = Math.max(1, Number.parseInt(readParam(sp.page) || '1', 10) || 1);
  const initialValues = {
    q: readParam(sp.q),
    genres: readParam(sp.genres),
    year: readParam(sp.year),
    season: readParam(sp.season),
    type: readParam(sp.type),
    status: readParam(sp.status),
    min_score: readParam(sp.min_score),
    order_by: readParam(sp.order_by),
  };

  const [searchRes, genresRes] = await Promise.allSettled([
    searchReleasedAnimeWithCorrection(
      {
        ...initialValues,
        order_by: initialValues.order_by || undefined,
        sort: initialValues.order_by === 'title' ? 'asc' : 'desc',
        page,
        limit: 21,
      },
      readParam(sp.no_correct) !== '1',
    ),
    getAnimeGenres(),
  ]);

  if (searchRes.status === 'rejected') {
    return (
      <SectionError
        title="Search"
        message="Can't reach the anime search service right now."
      />
    );
  }

  const genres = genresRes.status === 'fulfilled' ? genresRes.value : [];

  return (
    <SearchResultsClient
      initialItems={searchRes.value.data}
      initialPagination={searchRes.value.pagination}
      genres={genres}
      initialValues={initialValues}
      correctedQuery={searchRes.value.corrected ? searchRes.value.correctedQuery : undefined}
    />
  );
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const sp = await searchParams;

  return (
    <Suspense fallback={<AnimeRowSkeleton count={10} />}>
      <SearchResultsSection sp={sp} />
    </Suspense>
  );
}
