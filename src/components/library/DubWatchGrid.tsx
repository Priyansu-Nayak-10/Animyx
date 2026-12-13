'use client';

import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { Anime, AnimeStatus } from '@/lib/anilist/types';
import type { DubWatchEntry } from '@/components/providers/LibraryProvider';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { getDubWatchLabel } from '@/components/library/libraryUtils';

interface DubWatchGridProps {
  items: DubWatchEntry[];
  enrichedMap: Record<number, Anime>;
  animationKey: string;
  onRemove: (anilistId: number) => void;
}

function dubWatchToAnime(item: DubWatchEntry): Anime {
  const status = (item.airing_status as AnimeStatus | null) || 'Finished';
  return {
    id: item.anilist_id,
    malId: item.mal_id ?? null,
    title: item.title || `Anime #${item.anilist_id}`,
    titleRomaji: item.title || `Anime #${item.anilist_id}`,
    image: item.image_url || '',
    banner: null,
    synopsis: item.synopsis ?? '',
    score: item.score ?? null,
    format: item.format ?? null,
    episodes: item.episodes_total ?? null,
    duration: null,
    status,
    rawStatus: null,
    season: null,
    year: item.year ?? null,
    genres: item.genres ?? [],
    studios: [],
    nextEpisode: null,
  };
}

export function DubWatchGrid({
  items,
  enrichedMap,
  animationKey,
  onRemove,
}: DubWatchGridProps) {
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
      {items.map((item, idx) => {
        const anime = enrichedMap[item.anilist_id] ?? dubWatchToAnime(item);
        const label = getDubWatchLabel(
          item.last_dub_status,
          anime.rawStatus ?? anime.status ?? item.airing_status,
        );

        return (
          <AnimeCard
            key={item.anilist_id}
            variant="browse"
            anime={anime}
            index={idx}
            nowSec={nowSec}
            animateEntrance
            dubWatchLabel={label}
            onRemoveDubWatch={() => onRemove(item.anilist_id)}
            footerSlot={
              <button
                type="button"
                onClick={() => onRemove(item.anilist_id)}
                aria-label={`Remove ${anime.title} from Dub Watch`}
                className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#a9a5c4] transition-colors hover:text-[#fca5a5] sm:hidden cursor-pointer"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                <span>Remove</span>
              </button>
            }
          />
        );
      })}
    </div>
  );
}
