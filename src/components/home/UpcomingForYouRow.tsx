'use client';

import { useEffect, useState } from 'react';
import type { Anime } from '@/lib/anilist/types';
import { getUpcomingForYouAction } from '@/lib/actions/recommendations';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { SectionHeader } from './SectionHeader';

export function UpcomingForYouRow({ limit = 6 }: { limit?: number }) {
  const { user, entries } = useLibrary();
  const [items, setItems] = useState<Anime[]>([]);

  useEffect(() => {
    if (!user) {
      setItems([]);
      return;
    }
    let cancelled = false;
    void getUpcomingForYouAction(limit).then((res) => {
      if (!cancelled) setItems(res.data ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, [user, entries.size, limit]);

  if (!user || items.length === 0) return null;

  return (
    <section className="space-y-4">
      <SectionHeader
        title="Upcoming for you"
        subtitle="Unreleased anime matching your taste. Follow for release alerts."
        href="/discover?status=NOT_YET_RELEASED&order_by=popularity"
        linkLabel="View all"
      />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {items.map((anime, idx) => (
          <AnimeCard key={anime.id} anime={anime} index={idx} metaMode="genre" showQuickAdd={false} />
        ))}
      </div>
    </section>
  );
}
