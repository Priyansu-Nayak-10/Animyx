'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import { AnimeCard } from './AnimeCard';

interface AnimeRowProps {
  title: string;
  href?: string;
  items: Anime[];
}

export function AnimeRow({ title, href, items }: AnimeRowProps) {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-heading text-lg font-semibold text-text md:text-xl">{title}</h2>
        {href && (
          <Link
            href={href}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-xs font-medium text-accent transition-colors hover:text-accent-pink"
          >
            See all
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-muted">
          No anime available right now.
        </div>
      ) : (
        <div className="flex gap-3.5 overflow-x-auto pb-2 snap-x snap-mandatory sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:pb-0 md:grid-cols-4 lg:grid-cols-6">
          {items.map((anime, idx) => (
            <div key={anime.id} className="w-[152px] shrink-0 snap-start sm:w-auto">
              <AnimeCard anime={anime} index={idx} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
