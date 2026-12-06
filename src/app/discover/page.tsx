import { Suspense } from 'react';
import { getAnimeGenres, searchAnime } from '@/lib/jikan/client';
import { DiscoverClient } from '@/components/discover/DiscoverClient';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';

interface DiscoverPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function readParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
}

export default async function DiscoverPage({ searchParams }: DiscoverPageProps) {
  const sp = await searchParams;
  const initialValues = {
    q: readParam(sp.q),
    genres: readParam(sp.genres),
    year: readParam(sp.year),
    season: readParam(sp.season),
    type: readParam(sp.type),
    status: readParam(sp.status),
    min_score: readParam(sp.min_score),
    order_by: readParam(sp.order_by) || 'members',
  };

  const [searchRes, genresRes] = await Promise.allSettled([
    searchAnime({
      ...initialValues,
      sort: initialValues.order_by === 'title' ? 'asc' : 'desc',
      page: 1,
      limit: 24,
    }),
    getAnimeGenres(),
  ]);

  const initialData =
    searchRes.status === 'fulfilled'
      ? searchRes.value
      : { data: [], pagination: { last_visible_page: 1, has_next_page: false, current_page: 1 } };
  const genres = genresRes.status === 'fulfilled' ? genresRes.value : [];

  return (
    <Suspense fallback={<AnimeRowSkeleton count={12} />}>
      <DiscoverClient
        initialItems={initialData.data}
        initialPagination={initialData.pagination}
        genres={genres}
        initialValues={initialValues}
      />
    </Suspense>
  );
}
