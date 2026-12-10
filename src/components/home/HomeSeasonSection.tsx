'use client';

import { useState } from 'react';
import type { Anime } from '@/lib/anilist/types';
import { cn } from '@/lib/utils';
import { HorizontalAnimeRow } from './HorizontalAnimeRow';
import { SectionHeader } from './SectionHeader';

interface SeasonBucket {
  label: string;
  seasonParam: string;
  year: number;
  items: Anime[];
}

interface HomeSeasonSectionProps {
  current: SeasonBucket;
  next: SeasonBucket;
}

export function HomeSeasonSection({ current, next }: HomeSeasonSectionProps) {
  const [tab, setTab] = useState<'current' | 'next'>('current');
  const active = tab === 'current' ? current : next;

  const rightSlot = (
    <div
      role="group"
      aria-label="Select anime season"
      className="inline-flex items-center rounded-full border border-border bg-card p-0.5"
    >
      <button
        type="button"
        aria-pressed={tab === 'current'}
        onClick={() => setTab('current')}
        className={cn(
          'rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer',
          tab === 'current' ? 'accent-gradient text-white' : 'text-muted hover:text-text',
        )}
      >
        {current.label}
      </button>
      <button
        type="button"
        aria-pressed={tab === 'next'}
        onClick={() => setTab('next')}
        className={cn(
          'rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer',
          tab === 'next' ? 'accent-gradient text-white' : 'text-muted hover:text-text',
        )}
      >
        {next.label}
      </button>
    </div>
  );

  return (
    <section className="space-y-4">
      <SectionHeader
        title="This season"
        subtitle="New releases, no repeats from the rows above"
        href={`/discover?season=${active.seasonParam}&year=${active.year}&order_by=popularity`}
        linkLabel="View all"
        rightSlot={rightSlot}
      />
      <HorizontalAnimeRow items={active.items} />
    </section>
  );
}
