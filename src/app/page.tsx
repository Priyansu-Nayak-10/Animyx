import { Suspense } from 'react';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { LandingPage } from '@/components/home/LandingPage';
import { HeroCarousel } from '@/components/anime/HeroCarousel';
import { HorizontalAnimeRow } from '@/components/home/HorizontalAnimeRow';
import { AnimeRowSkeleton, HeroSkeleton, Skeleton } from '@/components/ui/Skeletons';
import { SectionError } from '@/components/ui/SectionError';
import { SectionHeader } from '@/components/home/SectionHeader';
import { HomeAiringWeek } from '@/components/home/HomeAiringWeek';
import { HomeSeasonSection } from '@/components/home/HomeSeasonSection';
import { HomeUpdatesSection } from '@/components/home/HomeUpdatesSection';
import { HomeRecommended } from '@/components/home/HomeRecommended';
import { HomeImportBanner } from '@/components/home/HomeImportBanner';
import { HomeTelegramBanner } from '@/components/home/HomeTelegramBanner';
import {
  getCurrentAnimeSeason,
  getHeroTrendingAnime,
  getNextAnimeSeason,
  getSeasonAnime,
  getTrendingAnime,
  getWeeklyAiringScheduleWithFallback,
} from '@/lib/anilist/client';
import { getAnimeUpdatesWithFallback } from '@/lib/anilist/features';
import { formatLastUpdatedNote } from '@/lib/anilist/persistentCache';

export const metadata: Metadata = {
  title: 'Home',
};

export const dynamic = 'force-dynamic';

function getNowSec() {
  return Math.floor(Date.now() / 1000);
}

function formatSeasonLabel(season: string, year: number): string {
  const s = season.charAt(0).toUpperCase() + season.slice(1).toLowerCase();
  return `${s} ${year}`;
}

async function HeroSection() {
  let heroItems = null;
  try {
    heroItems = await getHeroTrendingAnime(5);
  } catch {
    return <SectionError message="Can't reach the anime service right now" />;
  }
  return <HeroCarousel items={heroItems} />;
}

async function AiringWeekSection() {
  const nowSec = getNowSec();
  const { entries, fromCache, updatedAt } = await getWeeklyAiringScheduleWithFallback(
    nowSec - 3 * 86400,
    nowSec + 7 * 86400,
  );
  if (!entries) {
    return <SectionError title="Airing this week" />;
  }
  return (
    <div className="space-y-1.5">
      <HomeAiringWeek schedule={entries} />
      {fromCache && updatedAt && (
        <p className="text-right text-[11px] text-muted">
          {formatLastUpdatedNote(updatedAt)}
        </p>
      )}
    </div>
  );
}

async function TrendingSection() {
  let trending = null;
  let rankStart = 6;
  try {
    const [heroRes, trendingRes] = await Promise.allSettled([
      getHeroTrendingAnime(5),
      getTrendingAnime(25),
    ]);
    if (trendingRes.status === 'fulfilled') {
      const heroIds =
        heroRes.status === 'fulfilled'
          ? new Set(heroRes.value.map((a) => a.id))
          : new Set<number>();
      rankStart = heroIds.size + 1;
      trending = trendingRes.value.filter((a) => !heroIds.has(a.id)).slice(0, 20);
    }
  } catch {
    trending = null;
  }

  if (!trending) {
    return <SectionError title="Trending now" />;
  }

  return (
    <section className="space-y-4">
      <SectionHeader
        title="Trending now"
        subtitle="Most popular anime right now, after the top 5 above"
        href="/explore?order_by=trending"
        linkLabel="View all"
      />
      <HorizontalAnimeRow items={trending} showRank rankStart={rankStart} />
    </section>
  );
}

async function SeasonNowSection() {
  const currentMeta = getCurrentAnimeSeason();
  const nextMeta = getNextAnimeSeason();

  let currentItems = null;
  let nextItems: Awaited<ReturnType<typeof getSeasonAnime>> = [];
  try {
    const [heroRes, trendingRes, currentRes, nextRes] = await Promise.allSettled([
      getHeroTrendingAnime(5),
      getTrendingAnime(25),
      getSeasonAnime(currentMeta.season, currentMeta.year, 24),
      getSeasonAnime(nextMeta.season, nextMeta.year, 24),
    ]);

    if (currentRes.status === 'fulfilled') {
      const usedIds = new Set<number>();
      if (heroRes.status === 'fulfilled') {
        for (const a of heroRes.value) usedIds.add(a.id);
      }
      if (trendingRes.status === 'fulfilled') {
        for (const a of trendingRes.value) usedIds.add(a.id);
      }
      currentItems = currentRes.value.filter((a) => !usedIds.has(a.id)).slice(0, 18);
      nextItems =
        nextRes.status === 'fulfilled'
          ? nextRes.value.filter((a) => !usedIds.has(a.id)).slice(0, 18)
          : [];
    }
  } catch {
    currentItems = null;
  }

  if (!currentItems) {
    return <SectionError title="This season" />;
  }

  return (
    <HomeSeasonSection
      current={{
        label: formatSeasonLabel(currentMeta.season, currentMeta.year),
        seasonParam: currentMeta.season.toLowerCase(),
        year: currentMeta.year,
        items: currentItems,
      }}
      next={{
        label: formatSeasonLabel(nextMeta.season, nextMeta.year),
        seasonParam: nextMeta.season.toLowerCase(),
        year: nextMeta.year,
        items: nextItems,
      }}
    />
  );
}

async function UpdatesSection() {
  const serverNowSec = getNowSec();
  const { data, fromCache, updatedAt } = await getAnimeUpdatesWithFallback();
  if (!data) {
    return <SectionError title="Latest updates" message="Could not load anime updates." />;
  }
  return (
    <div className="space-y-1.5">
      <HomeUpdatesSection items={data.updates} serverNowSec={serverNowSec} />
      {fromCache && updatedAt && (
        <p className="text-right text-[11px] text-muted">
          {formatLastUpdatedNote(updatedAt)}
        </p>
      )}
    </div>
  );
}

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return <LandingPage />;
  }

  return (
    <div className="space-y-8">
      {/* 1. Hero Carousel (Top 5 Trending Airing) */}
      <Suspense fallback={<HeroSkeleton />}>
        <HeroSection />
      </Suspense>

      {/* 2. Airing this week */}
      <Suspense fallback={<Skeleton className="h-44 w-full rounded-2xl" />}>
        <AiringWeekSection />
      </Suspense>

      {/* 3. Trending now (after the top 5 hero items) */}
      <Suspense fallback={<AnimeRowSkeleton count={6} />}>
        <TrendingSection />
      </Suspense>

      {/* 4. This season (with next season toggle, deduplicated) */}
      <Suspense fallback={<AnimeRowSkeleton count={6} />}>
        <SeasonNowSection />
      </Suspense>

      {/* 5. Latest updates */}
      <Suspense fallback={<Skeleton className="h-44 w-full rounded-2xl" />}>
        <UpdatesSection />
      </Suspense>

      {/* 6. Recommended for you (logged-in users with >= 3 Completed entries) */}
      <HomeRecommended />

      {/* 7. Import & Telegram banners */}
      <div className="space-y-3">
        <HomeImportBanner />
        <HomeTelegramBanner />
      </div>
    </div>
  );
}
