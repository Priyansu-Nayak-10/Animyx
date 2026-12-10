'use client';

import { useEffect, useState } from 'react';
import type { Anime } from '@/lib/anilist/types';
import type { LibraryEntry } from '@/components/providers/LibraryProvider';
import { LibraryRow } from './LibraryRow';

interface LibraryListProps {
  entries: LibraryEntry[];
  enrichedMap: Record<number, Anime>;
  animationKey: string;
  onUpdate: (
    anilistId: number,
    patch: Partial<Pick<LibraryEntry, 'status' | 'rating' | 'tags' | 'notes'>>,
  ) => Promise<void>;
  onEdit: (entry: LibraryEntry) => void;
  onConfirmRemove: (entry: LibraryEntry) => void;
}

export function LibraryList({
  entries,
  enrichedMap,
  animationKey,
  onUpdate,
  onEdit,
  onConfirmRemove,
}: LibraryListProps) {
  const [nowSec, setNowSec] = useState<number | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => setNowSec(Math.floor(Date.now() / 1000)), 0);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <div key={animationKey} className="mt-[26px] grid gap-3">
      {entries.map((entry, idx) => (
        <LibraryRow
          key={entry.anilist_id}
          entry={entry}
          enriched={enrichedMap[entry.anilist_id]}
          index={idx}
          nowSec={nowSec}
          onUpdate={onUpdate}
          onEdit={onEdit}
          onConfirmRemove={onConfirmRemove}
        />
      ))}
    </div>
  );
}
