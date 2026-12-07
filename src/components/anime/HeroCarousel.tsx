'use client';

import { useEffect, useRef, useState, type TouchEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Flame, Info, Star } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';
import type { Anime } from '@/lib/anilist/types';
import { cn, getAnimeTitle, getPosterUrl } from '@/lib/utils';
import { AddToListMenu } from './AddToListMenu';
import { SectionError } from '@/components/ui/SectionError';

interface HeroCarouselProps {
  items: Anime[];
}

export function HeroCarousel({ items }: HeroCarouselProps) {
  const prefersReducedMotion = useReducedMotion();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (items.length <= 1 || paused || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setActive((i) => (i + 1) % items.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [items.length, paused, prefersReducedMotion]);

  if (!items.length) {
    return <SectionError message="Can't reach the anime service right now" />;
  }

  const current = items[active] ?? items[0];
  const title = getAnimeTitle(current);
  const poster = getPosterUrl(current);
  const hasBanner = Boolean(current.banner && current.banner !== poster);
  const bgSrc = current.banner || poster;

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
      aria-label="Most hyped anime"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative overflow-hidden rounded-2xl border border-border bg-surface"
    >
      <div className="relative flex min-h-[380px] items-end p-6 md:min-h-[430px] md:items-center md:p-10">
        {/* Background Banner (visible on first paint, no opacity:0 initial state) */}
        {bgSrc && (
          <div className="pointer-events-none absolute inset-0">
            <Image
              src={bgSrc}
              alt=""
              fill
              priority
              sizes="100vw"
              className={cn(
                'object-cover transition-opacity duration-500',
                hasBanner ? 'opacity-45' : 'scale-105 opacity-30 blur-md',
              )}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-bg via-bg/85 to-bg/35" />
            <div className="absolute inset-0 bg-gradient-to-t from-bg via-transparent to-bg/20" />
          </div>
        )}

        {/* Content */}
        <div className="relative z-10 max-w-2xl space-y-3.5 pb-6 md:pb-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="accent-gradient inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white shadow-md">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              #{active + 1} Most hyped
            </span>
            {(current.season || current.year) && (
              <span className="rounded-full border border-border bg-elevated/90 px-3 py-1 text-xs font-medium text-muted">
                {[current.season, current.year].filter(Boolean).join(' ')}
              </span>
            )}
          </div>

          <h1 className="font-heading text-2xl font-bold leading-tight text-text sm:text-3xl md:text-4xl">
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
              <span>{current.score ? `• ${metaParts.join(' • ')}` : metaParts.join(' • ')}</span>
            )}
          </div>

          <p className="line-clamp-2 text-sm leading-relaxed text-muted">
            {current.synopsis || 'Upcoming and trending anime release on Animyx.'}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <AddToListMenu anilistId={current.id} variant="primary" />
            <Link
              href={`/anime/${current.id}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-elevated/90 px-4 text-sm font-medium text-text transition-colors hover:border-accent/50"
            >
              <Info className="h-4 w-4" aria-hidden="true" />
              Details
            </Link>
          </div>
        </div>

        {/* Prev / Next Arrow Controls */}
        {items.length > 1 && (
          <div className="absolute right-4 bottom-4 z-10 flex items-center gap-2 md:right-8 md:bottom-8">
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
            className="absolute bottom-5 left-6 z-10 flex items-center gap-1.5 md:bottom-8 md:left-10"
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
                  className={cn(
                    'h-2 rounded-full transition-all cursor-pointer',
                    isActive
                      ? 'accent-gradient w-7'
                      : 'w-2 bg-white/30 hover:bg-white/60',
                  )}
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
