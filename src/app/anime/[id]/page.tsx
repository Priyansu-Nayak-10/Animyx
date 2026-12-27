import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AniListError, getAnimeDetail } from '@/lib/anilist/client';
import { getAnimeWatchOrder } from '@/lib/anilist/watchOrder';
import { getDubStatus, getDubStatusMap } from '@/lib/dubs/mydublist';
import { AnimeDetailClient } from '@/components/anime/AnimeDetailClient';
import { DetailSkeleton } from '@/components/ui/Skeletons';
import { SectionError } from '@/components/ui/SectionError';

interface AnimeDetailPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: AnimeDetailPageProps): Promise<Metadata> {
  const { id } = await params;
  const anilistId = Number.parseInt(id, 10);
  if (!Number.isFinite(anilistId) || anilistId <= 0) {
    return { title: 'Anime' };
  }
  try {
    const anime = await Promise.race([
      getAnimeDetail(anilistId),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
    ]);
    return { title: anime?.title || 'Anime' };
  } catch {
    return { title: 'Anime' };
  }
}

async function AnimeDetailCore({ anilistId }: { anilistId: number }) {
  let anime = null;
  try {
    anime = await getAnimeDetail(anilistId);
  } catch (err) {
    if (err instanceof AniListError && err.status === 404) {
      notFound();
    }
    return <SectionError message="Can't reach the anime service right now" />;
  }
  const recMalIds = anime.recommendations
    .slice(0, 6)
    .map((r) => r.malId)
    .filter((id): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0);
  const [dubStatus, watchOrder, recDubStatuses] = await Promise.all([
    getDubStatus(anime.malId),
    getAnimeWatchOrder(anime),
    getDubStatusMap(recMalIds),
  ]);
  return (
    <AnimeDetailClient
      anime={anime}
      dubStatus={dubStatus}
      watchOrder={watchOrder}
      recDubStatuses={recDubStatuses}
    />
  );
}

export default async function AnimeDetailPage({ params }: AnimeDetailPageProps) {
  const { id } = await params;
  const anilistId = Number.parseInt(id, 10);
  if (!Number.isFinite(anilistId) || anilistId <= 0) notFound();

  return (
    <Suspense fallback={<DetailSkeleton />}>
      <AnimeDetailCore anilistId={anilistId} />
    </Suspense>
  );
}
