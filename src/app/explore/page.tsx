import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getAnimeGenresAndThemes } from '@/lib/anilist/client';
import { discoverAnime, isDefaultShuffleView } from '@/lib/anilist/discover';
import { getStudiosAndCreators } from '@/lib/anilist/features';
import { DiscoverClient, type ExploreTabKey } from '@/components/discover/DiscoverClient';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { SectionError } from '@/components/ui/SectionError';

export const metadata: Metadata = {
  title: 'Explore',
};

interface ExplorePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function readParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
}

function generateSeed(): string {
  return Math.random().toString(36).slice(2, 8);
}

async function ExploreSection({
  sp,
}: {
  sp: Record<string, string | string[] | undefined>;
}) {
  const rawTab = readParam(sp.tab);
  const initialTab: ExploreTabKey =
    rawTab === 'studios' || rawTab === 'creators' ? rawTab : 'anime';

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

  const [discoverRes, metaRes, studiosRes] = await Promise.allSettled([
    discoverAnime({
      ...initialValues,
      page,
      seed,
    }),
    getAnimeGenresAndThemes(),
    getStudiosAndCreators(),
  ]);

  if (discoverRes.status === 'rejected' && initialTab === 'anime') {
    return (
      <SectionError
        title="Explore"
        message="Can't reach the anime service right now"
      />
    );
  }

  const fallbackResult = {
    mode: 'shuffle' as const,
    items: [],
    currentPage: 1,
    totalPages: 1,
    totalCount: 0,
    hasNextPage: false,
  };

  const meta =
    metaRes.status === 'fulfilled' ? metaRes.value : { genres: [], themes: [] };
  const studioData =
    studiosRes.status === 'fulfilled' ? studiosRes.value : { studios: [], creators: [] };

  return (
    <DiscoverClient
      initialResult={discoverRes.status === 'fulfilled' ? discoverRes.value : fallbackResult}
      genres={meta.genres}
      themes={meta.themes}
      initialValues={initialValues}
      initialSeed={isShuffle ? seed : undefined}
      initialTab={initialTab}
      studios={studioData.studios}
      creators={studioData.creators}
    />
  );
}

export default async function ExplorePage({ searchParams }: ExplorePageProps) {
  const sp = await searchParams;

  return (
    <Suspense fallback={<AnimeRowSkeleton count={10} />}>
      <ExploreSection sp={sp} />
    </Suspense>
  );
}
