'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Anime } from '@/lib/anilist/types';
import { getAnimeTitle } from '@/lib/utils';

interface UpNextBannerProps {
  anime: Anime;
  episode: number;
  inLabel: string;
}

export function UpNextBanner({ anime, episode, inLabel }: UpNextBannerProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setMounted(true), 0);
    return () => window.clearTimeout(id);
  }, []);

  if (!mounted) {
    return (
      <div
        aria-hidden="true"
        className="mt-1 h-[58px] w-full rounded-[16px] border border-[rgba(124,58,237,0.4)] bg-[#13131c]"
      />
    );
  }

  return (
    <Link
      href={`/anime/${anime.id}`}
      className="group relative mt-1 flex flex-wrap items-center gap-x-4 gap-y-2.5 overflow-hidden rounded-[16px] border border-[rgba(124,58,237,0.4)] bg-[linear-gradient(90deg,rgba(124,58,237,0.24),#13131c_60%)] py-3.5 pr-4 pl-5 transition-colors hover:border-[rgba(192,38,211,0.6)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c3aed] sm:flex-nowrap sm:pr-5 sm:pl-6"
    >
      {/* 4px vertical gradient bar on left edge */}
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-1 bg-[linear-gradient(180deg,#7c3aed,#c026d3)]"
      />

      {/* Diagonal light shine sweep on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 -left-[60%] w-[40%] -skew-x-[20deg] bg-[linear-gradient(100deg,transparent,rgba(255,255,255,0.08),transparent)] transition-[left] duration-700 group-hover:left-[130%] motion-reduce:hidden"
      />

      {/* Left Pill */}
      <span className="relative z-10 inline-flex shrink-0 items-center gap-2 rounded-full bg-[linear-gradient(135deg,#7c3aed,#c026d3)] px-3.5 py-[7px] text-[0.82rem] font-semibold text-white shadow-[0_4px_16px_rgba(192,38,211,0.5)] tabular-nums motion-reduce:shadow-none">
        <span className="relative h-2 w-2 rounded-full bg-white">
          <span
            aria-hidden="true"
            className="absolute -inset-1 animate-ping rounded-full border-2 border-white opacity-75 motion-reduce:hidden"
          />
        </span>
        <span>Up next in {inLabel}</span>
      </span>

      {/* Middle Title + Episode */}
      <div className="relative z-10 order-3 min-w-0 flex-[1_0_100%] truncate text-base font-semibold text-[var(--ax-text)] sm:order-none sm:flex-1">
        {getAnimeTitle(anime)}{' '}
        <small className="text-[0.88em] font-normal text-[var(--ax-accent)] tabular-nums">
          • Episode {episode}
        </small>
      </div>

      {/* Right CTA */}
      <span className="relative z-10 ml-auto inline-flex shrink-0 items-center gap-1.5 text-[0.88rem] font-medium text-[var(--ax-accent)] transition-colors group-hover:text-white sm:ml-0">
        <span>View details</span>
        <span
          aria-hidden="true"
          className="inline-block transition-transform duration-200 group-hover:translate-x-[5px] motion-reduce:transition-none"
        >
          →
        </span>
      </span>
    </Link>
  );
}
