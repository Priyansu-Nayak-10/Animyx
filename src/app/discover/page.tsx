import { Suspense } from 'react';
import { getAnimeGenres, getShufflePoolAnime } from '@/lib/anilist/client';
import { searchReleasedAnimeWithCorrection } from '@/lib/anilist/searchTypo';
import { DiscoverClient } from '@/components/discover/DiscoverClient';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { SectionError } from '@/components/ui/SectionError';

interface DiscoverPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function readParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
}

function generateSeed(): string {
  return Math.random().toString(36).slice(2, 8);
}

async function DiscoverSection({
  sp,
}: {
  sp: Record<string, string | string[] | undefined>;
}) {
  const q = readParam(sp.q);
  const orderByRaw = readParam(sp.order_by);
  const page = Math.max(1, Number.parseInt(readParam(sp.page) || '1', 10) || 1);
  const isShuffle = (!orderByRaw || orderByRaw === 'shuffle') && !q;
  const seed = readParam(sp.seed) || generateSeed();

  const initialValues = {
    q,
    genres: readParam(sp.genres),
    year: readParam(sp.year),
    season: readParam(sp.season),
    type: readParam(sp.type),
    status: readParam(sp.status),
    min_score: readParam(sp.min_score),
    order_by: orderByRaw || 'shuffle',
  };

  const [searchRes, genresRes] = await Promise.allSettled([
    isShuffle
      ? getShufflePoolAnime(
          {
            genres: initialValues.genres || undefined,
            year: initialValues.year || undefined,
            season: initialValues.season || undefined,
            type: initialValues.type || undefined,
            status: initialValues.status || undefined,
            min_score: initialValues.min_score || undefined,
          },
          seed,
          page,
          18,
        )
      : searchReleasedAnimeWithCorrection(
          {
            ...initialValues,
            order_by: q && initialValues.order_by === 'shuffle' ? undefined : initialValues.order_by,
            sort: initialValues.order_by === 'title' ? 'asc' : 'desc',
            page,
            limit: 18,
          },
          true,
        ),
    getAnimeGenres(),
  ]);

  if (searchRes.status === 'rejected') {
    return (
      <SectionError
        title="Discover"
        message="Can't reach the anime service right now"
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
      initialSeed={isShuffle ? seed : undefined}
      isShuffle={isShuffle}
    />
  );
}

export default async function DiscoverPage({ searchParams }: DiscoverPageProps) {
  const sp = await searchParams;

  return (
    <Suspense fallback={<AnimeRowSkeleton count={10} />}>
      <DiscoverSection sp={sp} />
    </Suspense>
  );
}
