import { HeroCarousel } from '@/components/anime/HeroCarousel';
import { AnimeRow } from '@/components/anime/AnimeRow';
import { getMostHypedHero, getSeasonNowAnime, getTrendingAnime } from '@/lib/jikan/client';

export default async function HomePage() {
  const [heroRes, trendingRes, seasonRes] = await Promise.allSettled([
    getMostHypedHero(5),
    getTrendingAnime(12),
    getSeasonNowAnime(12),
  ]);

  const heroItems = heroRes.status === 'fulfilled' ? heroRes.value : [];
  const trending = trendingRes.status === 'fulfilled' ? trendingRes.value : [];
  const season = seasonRes.status === 'fulfilled' ? seasonRes.value : [];

  return (
    <div className="space-y-10">
      <HeroCarousel items={heroItems} />
      <AnimeRow title="Trending Now" href="/discover?order_by=members&status=airing" items={trending} />
      <AnimeRow title="This Season" href="/discover?order_by=score" items={season} />
    </div>
  );
}
