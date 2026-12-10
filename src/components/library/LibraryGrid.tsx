'use client';

import { useEffect, useState } from 'react';
import type { Anime } from '@/lib/anilist/types';
import type { LibraryEntry } from '@/components/providers/LibraryProvider';
import { PosterCard } from './PosterCard';

interface LibraryGridProps {
  entries: LibraryEntry[];
  enrichedMap: Record<number, Anime>;
  animationKey: string;
  onEdit: (entry: LibraryEntry) => void;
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
        <PosterCard
          key={entry.anilist_id}
          entry={entry}
          enriched={enrichedMap[entry.anilist_id]}
          index={idx}
          nowSec={nowSec}
          onEdit={onEdit}
        />
      ))}
    </div>
  );
}
