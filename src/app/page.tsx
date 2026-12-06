import { Suspense } from 'react';
import { HeroCarousel } from '@/components/anime/HeroCarousel';
import { AnimeRow } from '@/components/anime/AnimeRow';
import { AnimeRowSkeleton, HeroSkeleton } from '@/components/ui/Skeletons';
import { SectionError } from '@/components/ui/SectionError';
import { getMostHypedHero, getSeasonNowAnime, getTrendingAnime } from '@/lib/anilist/client';

async function HeroSection() {
  try {
    const heroItems = await getMostHypedHero(5);
    return <HeroCarousel items={heroItems} />;
  } catch {
    return <SectionError message="Could not load featured anime right now." />;
  }
}

async function TrendingSection() {
  try {
    const trending = await getTrendingAnime(12);
    return (
      <AnimeRow
        title="Trending Now"
        href="/discover?order_by=members&status=airing"
        items={trending}
      />
    );
  } catch {
    return <SectionError title="Trending Now" message="Could not load trending anime." />;
  }
}

async function SeasonNowSection() {
  try {
    const season = await getSeasonNowAnime(12);
    return <AnimeRow title="This Season" href="/discover?order_by=score" items={season} />;
  } catch {
    return <SectionError title="This Season" message="Could not load seasonal anime." />;
  }
}

export default function HomePage() {
  return (
    <div className="space-y-10">
      <Suspense fallback={<HeroSkeleton />}>
        <HeroSection />
      </Suspense>
      <Suspense fallback={<AnimeRowSkeleton count={6} />}>
        <TrendingSection />
      </Suspense>
      <Suspense fallback={<AnimeRowSkeleton count={6} />}>
        <SeasonNowSection />
      </Suspense>
    </div>
  );
}
