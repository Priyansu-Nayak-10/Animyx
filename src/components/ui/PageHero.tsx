import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { KanjiWatermark } from './KanjiWatermark';

interface PageHeroProps {
  title: string;
  subtitle?: ReactNode;
  kanji?: string;
  rightSlot?: ReactNode;
  className?: string;
}

export function PageHero({
  title,
  subtitle,
  kanji,
  rightSlot,
  className,
}: PageHeroProps) {
  return (
    <section className={cn('ax-hero px-4 py-5 sm:px-6 sm:py-[26px]', className)}>
      {/* Speed lines */}
      <div aria-hidden="true" className="ax-speed-lines pointer-events-none absolute inset-0" />

      {/* Halftone dots */}
      <div
        aria-hidden="true"
        className="ax-halftone pointer-events-none absolute -top-5 -right-5 h-[210px] w-[340px]"
      />

      {/* Giant faint kanji watermark */}
      {kanji && (
        <KanjiWatermark
          kanji={kanji}
          className="absolute right-[10px] -top-4 text-[7rem] opacity-10 sm:right-[150px] sm:-top-[26px] sm:text-[11rem] sm:opacity-[0.14]"
        />
      )}

      <div className="relative z-10 flex flex-wrap items-end justify-between gap-3.5">
        <div className="min-w-0">
          <h1 className="font-ax-display ax-title-gradient m-0 break-words text-[1.9rem] leading-tight tracking-[0.04em] sm:text-[3rem] sm:leading-none">
            {title}{' '}
            <span
              aria-hidden="true"
              className="align-[0.3em] text-[1.2rem] [webkit-text-fill-color:#e879f9] text-[#e879f9] sm:text-[1.5rem]"
            >
              ✦
            </span>
          </h1>
          {subtitle && (
            <p className="mt-2 text-sm text-[var(--ax-muted)]">{subtitle}</p>
          )}
        </div>

        {rightSlot && <div className="relative z-10">{rightSlot}</div>}
      </div>
    </section>
  );
}
