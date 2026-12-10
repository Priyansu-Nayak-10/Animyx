'use client';

import { useEffect, useState } from 'react';
import type { Anime, AnimeStatus } from '@/lib/anilist/types';
import type { LibraryEntry } from '@/components/providers/LibraryProvider';
import { AnimeCard } from '@/components/anime/AnimeCard';

interface LibraryGridProps {
  entries: LibraryEntry[];
  enrichedMap: Record<number, Anime>;
  animationKey: string;
  onEdit: (entry: LibraryEntry) => void;
}

function entryToAnime(entry: LibraryEntry): Anime {
  const status = (entry.airing_status as AnimeStatus | null) || 'Finished';
  return {
    id: entry.anilist_id,
    malId: entry.mal_id ?? null,
    title: entry.title || `Anime #${entry.anilist_id}`,
    titleRomaji: entry.title || `Anime #${entry.anilist_id}`,
    image: entry.image_url || '',
    banner: null,
    synopsis: entry.synopsis ?? '',
    score: entry.score ?? null,
    format: entry.format ?? null,
    episodes: entry.episodes_total ?? null,
    duration: entry.duration_minutes ?? null,
    status,
    rawStatus: null,
    season: null,
    year: entry.year ?? null,
    genres: entry.genres ?? [],
    studios: [],
    nextEpisode: null,
  };
}

export function LibraryGrid({
  entries,
  enrichedMap,
  animationKey,
  onEdit,
}: LibraryGridProps) {
  const [nowSec, setNowSec] = useState<number | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => setNowSec(Math.floor(Date.now() / 1000)), 0);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <div
      key={animationKey}
      className="mt-[26px] grid grid-cols-2 gap-x-3 gap-y-[22px] sm:grid-cols-[repeat(auto-fill,minmax(172px,1fr))] sm:gap-x-[18px] sm:gap-y-[26px]"
    >
      {entries.map((entry, idx) => (
        <AnimeCard
          key={entry.anilist_id}
          variant="library"
          entry={entry}
          anime={enrichedMap[entry.anilist_id] ?? entryToAnime(entry)}
          index={idx}
          nowSec={nowSec}
          animateEntrance
          onEdit={onEdit}
        />
      ))}
    </div>
  );
}
