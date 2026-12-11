import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AnimyxLogo } from '@/components/brand/AnimyxLogo';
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
  getWeeklyAiringSchedule,
} from '@/lib/anilist/client';
import { getAnimeUpdates } from '@/lib/anilist/features';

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
  let schedule = null;
  try {
    schedule = await getWeeklyAiringSchedule(nowSec - 3 * 86400, nowSec + 7 * 86400);
  } catch {
    return <SectionError title="Airing this week" />;
  }
  return <HomeAiringWeek schedule={schedule} />;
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
        href="/discover?order_by=trending"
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
  let updates = null;
  try {
    const data = await getAnimeUpdates();
    updates = data.updates;
  } catch {
    updates = null;
  }
  if (!updates) {
    return <SectionError title="Latest updates" message="Could not load anime updates." />;
  }
  return <HomeUpdatesSection items={updates} serverNowSec={serverNowSec} />;
}

export default function HomePage() {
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

      {/* 8. Footer */}
      <footer className="flex flex-col justify-between gap-3 border-t border-border pt-5 pb-2 text-xs text-muted sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/" aria-label="Animyx home" className="inline-flex shrink-0 items-center">
            <AnimyxLogo size={28} withWordmark />
          </Link>
          <p>Data from AniList. No streaming.</p>
        </div>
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
