import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AniListError, getAnimeDetail } from '@/lib/anilist/client';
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
    const anime = await getAnimeDetail(anilistId);
    return { title: anime.title };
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
  return <AnimeDetailClient anime={anime} />;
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
