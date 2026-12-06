'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { JikanAnime } from '@/lib/jikan/types';
import { AnimeCard } from './AnimeCard';

interface AnimeRowProps {
  title: string;
  href?: string;
  items: JikanAnime[];
}

export function AnimeRow({ title, href, items }: AnimeRowProps) {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-heading text-lg font-semibold text-[#F2F2F7] md:text-xl">{title}</h2>
        {href && (
          <Link
            href={href}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-xs font-medium text-[#A78BFA] transition-colors hover:text-[#E879F9]"
          >
            See all
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-[#2A2A38] bg-[#14141C] p-8 text-center text-sm text-[#9A9AB0]">
          No anime available right now.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {items.map((anime, idx) => (
            <AnimeCard key={anime.mal_id} anime={anime} index={idx} />
          ))}
        </div>
      )}
    </section>
  );
}
