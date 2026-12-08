'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Anime } from '@/lib/anilist/types';
import { getProfileDashboardAction } from '@/lib/actions/profile';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { SectionHeader } from './SectionHeader';

export function HomeRecommended() {
  const { user, entries } = useLibrary();
  const [recs, setRecs] = useState<Anime[]>([]);

  const completedCount = useMemo(() => {
    let count = 0;
    for (const e of entries.values()) {
      if (e.status === 'completed') count += 1;
    }
    return count;
  }, [entries]);

  const eligible = Boolean(user && completedCount >= 3);

  useEffect(() => {
    if (!eligible) {
      setRecs([]);
      return;
    }
    let cancelled = false;
    void getProfileDashboardAction().then((res) => {
      if (!cancelled && res.data?.recommendations) {
        setRecs(res.data.recommendations.slice(0, 6));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [eligible]);

  if (!eligible || recs.length === 0) return null;

  return (
    <section className="space-y-4">
      <SectionHeader
        title="Recommended for you"
        subtitle="Based on your Completed list."
        href="/profile"
        linkLabel="View all"
      />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {recs.map((anime, idx) => (
          <AnimeCard key={anime.id} anime={anime} index={idx} metaMode="genre" />
        ))}
      </div>
    </section>
  );
}
