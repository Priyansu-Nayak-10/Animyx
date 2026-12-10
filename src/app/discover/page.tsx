import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getAnimeGenresAndThemes } from '@/lib/anilist/client';
import { discoverAnime, isDefaultShuffleView } from '@/lib/anilist/discover';
import { DiscoverClient } from '@/components/discover/DiscoverClient';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { SectionError } from '@/components/ui/SectionError';

export const metadata: Metadata = {
  title: 'Discover',
};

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
  const seed = readParam(sp.seed) || generateSeed();

  const initialValues = {
    q,
    genres: readParam(sp.genres),
    tags: readParam(sp.tags),
    year: readParam(sp.year),
    season: readParam(sp.season),
    type: readParam(sp.type),
    status: readParam(sp.status) === 'upcoming' ? '' : readParam(sp.status),
    min_score: readParam(sp.min_score),
    order_by: orderByRaw || (q.trim() ? 'relevance' : 'shuffle'),
  };

  const isShuffle = isDefaultShuffleView(initialValues);

  const [discoverRes, metaRes] = await Promise.allSettled([
    discoverAnime({
      ...initialValues,
      page,
      seed,
    }),
    getAnimeGenresAndThemes(),
  ]);

  if (discoverRes.status === 'rejected') {
    return (
      <SectionError
        title="Discover"
        message="Can't reach the anime service right now"
      />
    );
  }

  const meta =
    metaRes.status === 'fulfilled' ? metaRes.value : { genres: [], themes: [] };

  return (
    <DiscoverClient
      initialResult={discoverRes.value}
      genres={meta.genres}
      themes={meta.themes}
      initialValues={initialValues}
      initialSeed={isShuffle ? seed : undefined}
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
