import { Suspense } from 'react';
import { getAnimeGenres, searchAnime } from '@/lib/anilist/client';
import { DiscoverClient } from '@/components/discover/DiscoverClient';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { SectionError } from '@/components/ui/SectionError';

interface DiscoverPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function readParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
}

interface InitialDiscoverValues {
  q: string;
  genres: string;
  year: string;
  season: string;
  type: string;
  status: string;
  min_score: string;
  order_by: string;
}

async function DiscoverSection({ initialValues }: { initialValues: InitialDiscoverValues }) {
  const [searchRes, genresRes] = await Promise.allSettled([
    searchAnime({
      ...initialValues,
      sort: initialValues.order_by === 'title' ? 'asc' : 'desc',
      page: 1,
      limit: 24,
    }),
    getAnimeGenres(),
  ]);

  if (searchRes.status === 'rejected') {
    return (
      <SectionError
        title="Discover"
        message="Could not load the anime catalog right now."
      />
    );
  }

  const initialData = searchRes.value;
  const genres = genresRes.status === 'fulfilled' ? genresRes.value : [];

  return (
    <DiscoverClient
      initialItems={initialData.data}
      initialPagination={initialData.pagination}
      genres={genres}
      initialValues={initialValues}
    />
  );
}

export default async function DiscoverPage({ searchParams }: DiscoverPageProps) {
  const sp = await searchParams;
  const initialValues: InitialDiscoverValues = {
    q: readParam(sp.q),
    genres: readParam(sp.genres),
    year: readParam(sp.year),
    season: readParam(sp.season),
    type: readParam(sp.type),
    status: readParam(sp.status),
    min_score: readParam(sp.min_score),
    order_by: readParam(sp.order_by) || 'members',
  };

  return (
    <Suspense fallback={<AnimeRowSkeleton count={12} />}>
      <DiscoverSection initialValues={initialValues} />
    </Suspense>
  );
}
