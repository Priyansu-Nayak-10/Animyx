'use client';

import { useEffect, useState } from 'react';
import type { Anime, AnimeStatus } from '@/lib/anilist/types';
import type { LibraryEntry } from '@/components/providers/LibraryProvider';
import type { LibraryCardGroup } from '@/lib/series/types';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { StackedSeriesCard } from './StackedSeriesCard';

interface LibraryGridProps {
  entries: LibraryEntry[];
  groups?: LibraryCardGroup<LibraryEntry>[];
  enrichedMap: Record<number, Anime>;
  animationKey: string;
  onEdit: (entry: LibraryEntry) => void;
  onOpenStack?: (group: LibraryCardGroup<LibraryEntry>) => void;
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
  groups,
  enrichedMap,
  animationKey,
  onEdit,
  onOpenStack,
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
      {groups
        ? groups.map((group, idx) => {
            if (group.kind === 'stack' && onOpenStack) {
              return (
                <StackedSeriesCard
                  key={group.key}
                  group={group}
                  enrichedMap={enrichedMap}
                  index={idx}
                  animateEntrance
                  onOpen={onOpenStack}
                />
              );
            }
            const entry = group.entries[0];
            return (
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
            );
          })
        : entries.map((entry, idx) => (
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
