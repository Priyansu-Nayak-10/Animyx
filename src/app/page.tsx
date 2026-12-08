import { Suspense } from 'react';
import Link from 'next/link';
import { HeroCarousel } from '@/components/anime/HeroCarousel';
import { HorizontalAnimeRow } from '@/components/home/HorizontalAnimeRow';
import { AnimeRowSkeleton, HeroSkeleton, Skeleton } from '@/components/ui/Skeletons';
import { SectionError } from '@/components/ui/SectionError';
import { SectionHeader } from '@/components/home/SectionHeader';
import { HomeAiringWeek } from '@/components/home/HomeAiringWeek';
import { HomeLatestAlerts } from '@/components/home/HomeLatestAlerts';
import { HomeNewsSection } from '@/components/home/HomeNewsSection';
import { HomeRecommended } from '@/components/home/HomeRecommended';
import { HomeImportBanner } from '@/components/home/HomeImportBanner';
import {
  getCurrentAnimeSeason,
  getHeroTrendingAnime,
  getSeasonNowAnime,
  getTrendingAnime,
  getWeeklyAiringSchedule,
} from '@/lib/anilist/client';
import { fetchAllAnimeNews } from '@/lib/news/fetchNews';

async function HeroSection() {
  try {
    const heroItems = await getHeroTrendingAnime(5);
    return <HeroCarousel items={heroItems} />;
  } catch {
    return <SectionError message="Can't reach the anime service right now" />;
  }
}

async function TrendingSection() {
  try {
    const trending = await getTrendingAnime(20);
    return (
      <section className="space-y-4">
        <SectionHeader
          title="Trending now"
          subtitle="Most popular anime right now."
          href="/discover?order_by=trending"
          linkLabel="View all"
        />
        <HorizontalAnimeRow items={trending} showRank />
      </section>
    );
  } catch {
    return <SectionError title="Trending now" />;
  }
}

async function AiringWeekSection() {
  const nowSec = Math.floor(Date.now() / 1000);
  try {
    const schedule = await getWeeklyAiringSchedule(nowSec - 86400, nowSec + 6 * 86400);
    return <HomeAiringWeek schedule={schedule} />;
  } catch {
    return <SectionError title="Airing this week" />;
  }
}

async function SeasonNowSection() {
  const { season, year } = getCurrentAnimeSeason();
  const seasonLabel = season.charAt(0) + season.slice(1).toLowerCase();
  try {
    const items = await getSeasonNowAnime(20);
    return (
      <section className="space-y-4">
        <SectionHeader
          title="This season"
          subtitle={`${seasonLabel} ${year} new releases`}
          href={`/discover?season=${season.toLowerCase()}&year=${year}&order_by=members`}
          linkLabel="View all"
        />
        <HorizontalAnimeRow items={items} />
      </section>
    );
  } catch {
    return <SectionError title="This season" />;
  }
}

async function NewsSection() {
  try {
    const { items } = await fetchAllAnimeNews();
    return <HomeNewsSection items={items} />;
  } catch {
    return <SectionError title="Anime news" message="Could not load anime news headlines." />;
  }
}

export default function HomePage() {
  return (
    <div className="space-y-6">
      {/* Hero Carousel (Top 5 Trending Airing) */}
      <Suspense fallback={<HeroSkeleton />}>
        <HeroSection />
      </Suspense>

      {/* 1. Trending now (20-item horizontal row) */}
      <Suspense fallback={<AnimeRowSkeleton count={6} />}>
        <TrendingSection />
      </Suspense>

      {/* 2. Airing this week */}
      <Suspense fallback={<Skeleton className="h-44 w-full rounded-2xl" />}>
        <AiringWeekSection />
      </Suspense>

      {/* 3. This season (20-item horizontal row) */}
      <Suspense fallback={<AnimeRowSkeleton count={6} />}>
        <SeasonNowSection />
      </Suspense>

      {/* 4. Your latest alerts (hidden when NEXT_PUBLIC_ALERTS_ENABLED !== 'true') */}
      <HomeLatestAlerts />

      {/* 5. Anime news */}
      <Suspense fallback={<Skeleton className="h-56 w-full rounded-2xl" />}>
        <NewsSection />
      </Suspense>

      {/* 6. Recommended for you (logged-in users with >= 3 Completed entries) */}
      <HomeRecommended />

      {/* 7. Import banner */}
      <HomeImportBanner />

      {/* 8. Footer */}
      <footer className="flex flex-col justify-between gap-3 border-t border-border pt-5 pb-2 text-xs text-muted sm:flex-row sm:items-center">
        <p>Animyx. Data from AniList. No streaming.</p>
        <nav aria-label="Footer links" className="flex items-center gap-4">
          <Link href="/privacy" className="hover:text-text">
            Privacy
          </Link>
          <span aria-hidden="true">·</span>
          <Link href="/terms" className="hover:text-text">
            Terms
          </Link>
          <span aria-hidden="true">·</span>
          <Link href="/contact" className="hover:text-text">
            Contact
          </Link>
        </nav>
      </footer>
    </div>
  );
}
