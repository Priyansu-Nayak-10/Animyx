'use client';

import { useEffect, useRef, useState, type TouchEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Flame, Info, Star } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import { cn, getAnimeTitle, getPosterUrl } from '@/lib/utils';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { useDubStatus } from '@/lib/dubs/useDubStatus';
import { CardStatusBadge, SubDubBadges, hasAnimeReleasedEpisode } from '@/components/ui/CardStatusBadge';
import { AddToListMenu } from './AddToListMenu';
import { SectionError } from '@/components/ui/SectionError';

interface HeroCarouselProps {
  items: Anime[];
}

export function HeroCarousel({ items }: HeroCarouselProps) {
  const { entries } = useLibrary();
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setPrefersReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (items.length <= 1 || paused || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setActive((i) => (i + 1) % items.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [items.length, paused, prefersReducedMotion]);

  const current = items[active] ?? items[0];
  const currentDubStatus = useDubStatus(current?.malId);

  if (!items.length) {
    return <SectionError message="Can't reach the anime service right now" />;
  }
  const title = getAnimeTitle(current);
  const poster = getPosterUrl(current);
  const hasBanner = Boolean(current.banner && current.banner !== poster);
  const bgSrc = current.banner || poster;
  const currentEp =
    current.nextEpisode && current.nextEpisode.episode > 1
      ? current.nextEpisode.episode - 1
      : current.nextEpisode?.episode ?? null;
  const currentEntry = entries.get(current.id);
  const hasReleased = hasAnimeReleasedEpisode({
    rawStatus: current.rawStatus,
    status: current.status,
    nextEpisode: current.nextEpisode,
  });
  const hasDub = currentDubStatus === 'full' || currentDubStatus === 'partial';

  const goPrev = () => setActive((i) => (i - 1 + items.length) % items.length);
  const goNext = () => setActive((i) => (i + 1) % items.length);

  const handleTouchStart = (e: TouchEvent<HTMLElement>) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: TouchEvent<HTMLElement>) => {
    if (touchStartX.current === null || items.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 40) {
      if (delta < 0) goNext();
      else goPrev();
    }
  };

  const metaParts: string[] = [];
  if (current.format) metaParts.push(current.format);
  if (current.episodes) metaParts.push(`${current.episodes} eps`);
  if (current.studios[0]) metaParts.push(current.studios[0]);
  if (current.genres.length > 0) metaParts.push(current.genres.slice(0, 3).join(' · '));

  return (
    <section
      aria-label="Trending anime hero"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative overflow-hidden rounded-2xl border border-border bg-card"
    >
      <div className="relative flex min-h-[300px] items-end p-5 md:h-[380px] md:items-center md:p-8">
        {/* Background Artwork (right-weighted with left-to-right dark gradient) */}
        {bgSrc && (
          <div className="pointer-events-none absolute inset-0">
            <Image
              src={bgSrc}
              alt=""
              fill
              priority
              unoptimized
              sizes="100vw"
              className={cn(
                'object-cover object-center transition-opacity duration-500',
                hasBanner ? 'opacity-65' : 'scale-105 opacity-45 blur-md',
              )}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-bg via-bg/85 to-bg/20" />
            <div className="absolute inset-0 bg-gradient-to-t from-bg/95 via-transparent to-bg/25" />
          </div>
        )}

        {/* Content */}
        <div className="relative z-10 max-w-2xl space-y-2.5 pb-14 md:space-y-3 md:pb-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="accent-gradient inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white shadow-md">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              #{active + 1} Trending
            </span>
            {current.rawStatus === 'RELEASING' && (
              <span className="rounded-full border border-border bg-elevated/90 px-3 py-1 text-xs font-medium text-text">
                Airing now{currentEp ? ` · Ep ${currentEp}` : ''}
              </span>
            )}
            {currentEntry && <CardStatusBadge status={currentEntry.status} />}
            <SubDubBadges hasSub={hasReleased} hasDub={hasDub} />
          </div>

          <h1 className="line-clamp-1 font-heading text-2xl font-bold leading-tight text-text sm:text-3xl md:text-4xl">
            {title}
          </h1>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted tabular-nums">
            {typeof current.score === 'number' && current.score > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-text">
                <Star className="h-3.5 w-3.5 fill-status-plan text-status-plan" aria-hidden="true" />
                {current.score.toFixed(1)}
              </span>
            )}
            {metaParts.length > 0 && (
              <span>{current.score ? `· ${metaParts.join(' · ')}` : metaParts.join(' · ')}</span>
            )}
          </div>

          <p className="line-clamp-2 text-xs leading-relaxed text-muted sm:text-sm">
            {current.synopsis || 'Trending anime series on Animyx.'}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <AddToListMenu
              anilistId={current.id}
              airingStatus={current.rawStatus ?? current.status}
              snapshot={{
                mal_id: current.malId ?? null,
                title: current.title,
                image_url: current.image || null,
                format: current.format ?? null,
                episodes_total: current.episodes ?? null,
                duration_minutes: current.duration ?? null,
                score: current.score ?? null,
                genres: current.genres ?? [],
                studios: current.studios ?? [],
                airing_status: current.status ?? null,
              }}
              variant="primary"
            />
            <Link
              href={`/anime/${current.id}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-[11px] border border-border bg-elevated/90 px-4 text-sm font-medium text-text transition-colors hover:border-accent/50"
            >
              <Info className="h-4 w-4" aria-hidden="true" />
              Details
            </Link>
          </div>
        </div>

        {/* Prev / Next Arrow Controls */}
        {items.length > 1 && (
          <div className="absolute right-4 bottom-4 z-10 flex items-center gap-2 md:right-6 md:bottom-6">
            <button
              type="button"
              aria-label="Previous slide"
              onClick={goPrev}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-elevated/85 text-text backdrop-blur-md transition-colors hover:border-accent/60 hover:text-accent cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Next slide"
              onClick={goNext}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-elevated/85 text-text backdrop-blur-md transition-colors hover:border-accent/60 hover:text-accent cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Pagination Dots */}
        {items.length > 1 && (
          <div
            role="tablist"
            aria-label="Carousel slides"
            className="absolute bottom-4 left-5 z-10 flex items-center gap-1.5 md:bottom-6 md:left-8"
          >
            {items.map((item, idx) => {
              const isActive = idx === active;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Slide ${idx + 1}: ${getAnimeTitle(item)}`}
                  onClick={() => setActive(idx)}
                  className="flex min-h-11 min-w-6 items-center justify-center px-1 cursor-pointer"
                >
                  <span
                    className={cn(
                      'block h-2 rounded-full transition-all',
                      isActive
                        ? 'accent-gradient w-7'
                        : 'w-2 bg-white/30 hover:bg-white/60',
                    )}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
