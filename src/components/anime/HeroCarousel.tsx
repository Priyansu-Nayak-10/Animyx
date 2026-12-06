'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { Flame, Info, Star } from 'lucide-react';
import type { JikanAnime } from '@/lib/jikan/types';
import { cn, getAnimeTitle, getPosterUrl } from '@/lib/utils';
import { AddToListMenu } from './AddToListMenu';

interface HeroCarouselProps {
  items: JikanAnime[];
}

export function HeroCarousel({ items }: HeroCarouselProps) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (items.length <= 1) return;
    const timer = window.setInterval(() => {
      setActive((i) => (i + 1) % items.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [items.length]);

  if (!items.length) return null;

  const current = items[active] ?? items[0];
  const title = getAnimeTitle(current);
  const banner =
    current.trailer?.images?.maximum_image_url ||
    current.trailer?.images?.large_image_url ||
    getPosterUrl(current);
  const poster = getPosterUrl(current);

  return (
    <section
      aria-label="Most hyped anime"
      className="relative overflow-hidden rounded-2xl border border-[#2A2A38] bg-[#14141C]"
    >
      <div className="relative min-h-[380px] md:min-h-[420px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={current.mal_id}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ type: 'spring', stiffness: 260, damping: 28 }}
            className="relative grid min-h-[380px] items-end gap-6 p-6 md:min-h-[420px] md:grid-cols-[1fr_200px] md:items-center md:p-10"
          >
            {/* Cinematic Background Banner */}
            {banner && (
              <div className="pointer-events-none absolute inset-0">
                <Image
                  src={banner}
                  alt=""
                  fill
                  priority
                  sizes="100vw"
                  className="object-cover opacity-30 blur-[2px]"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#0B0B10] via-[#0B0B10]/85 to-[#0B0B10]/50" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B10] via-transparent to-transparent" />
              </div>
            )}

            {/* Left Content */}
            <div className="relative z-10 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="accent-gradient inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white shadow-md">
                  <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                  #{active + 1} Most hyped
                </span>
                {typeof current.score === 'number' && current.score > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#2A2A38] bg-[#1C1C27]/90 px-2.5 py-1 text-xs font-semibold text-[#F2F2F7] tabular-nums">
                    <Star className="h-3 w-3 fill-[#FBBF24] text-[#FBBF24]" aria-hidden="true" />
                    {current.score.toFixed(1)}
                  </span>
                )}
              </div>

              <h1 className="font-heading max-w-2xl text-2xl font-bold leading-tight text-[#F2F2F7] sm:text-3xl md:text-4xl">
                {title}
              </h1>

              <p className="line-clamp-3 max-w-xl text-sm leading-relaxed text-[#9A9AB0]">
                {current.synopsis || 'Upcoming and trending anime release on Animyx.'}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <AddToListMenu malId={current.mal_id} variant="primary" />
                <Link
                  href={`/anime/${current.mal_id}`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#2A2A38] bg-[#1C1C27]/90 px-4 text-sm font-medium text-[#F2F2F7] transition-colors hover:border-[#A78BFA]/50"
                >
                  <Info className="h-4 w-4" aria-hidden="true" />
                  Details
                </Link>
              </div>
            </div>

            {/* Right Poster */}
            <div className="relative z-10 hidden aspect-[2/3] w-full overflow-hidden rounded-2xl border border-[#2A2A38] shadow-2xl md:block">
              {poster && (
                <Image
                  src={poster}
                  alt={title}
                  fill
                  sizes="200px"
                  className="object-cover"
                />
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Thumbnail strip as carousel indicator */}
      <div className="relative z-10 flex items-center gap-2.5 overflow-x-auto border-t border-[#2A2A38] bg-[#0B0B10]/80 px-4 py-3 backdrop-blur-md md:px-10">
        {items.map((item, idx) => {
          const thumb = getPosterUrl(item);
          const isActive = idx === active;
          return (
            <button
              key={item.mal_id}
              type="button"
              aria-label={`Show slide ${idx + 1}: ${getAnimeTitle(item)}`}
              aria-current={isActive ? 'true' : undefined}
              onClick={() => setActive(idx)}
              className={cn(
                'relative flex min-h-11 shrink-0 items-center gap-2.5 rounded-xl border px-2 py-1.5 text-left transition-all cursor-pointer',
                isActive
                  ? 'border-[#A78BFA] bg-[#1C1C27] shadow-md'
                  : 'border-[#2A2A38] bg-[#14141C]/70 opacity-70 hover:opacity-100',
              )}
            >
              <div className="relative h-9 w-6 shrink-0 overflow-hidden rounded-md bg-[#1C1C27]">
                {thumb && <Image src={thumb} alt="" fill sizes="24px" className="object-cover" />}
              </div>
              <span className="hidden max-w-[120px] truncate text-xs font-medium text-[#F2F2F7] sm:inline">
                {getAnimeTitle(item)}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
