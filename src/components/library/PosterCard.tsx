'use client';

import type { CSSProperties } from 'react';
import Link from 'next/link';
import { Edit3 } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import type { LibraryEntry } from '@/components/providers/LibraryProvider';
import { cn } from '@/lib/utils';
import { PosterVisual } from './PosterVisual';
import { formatNextEpCountdown, STATUS_META } from './libraryUtils';

interface PosterCardProps {
  entry: LibraryEntry;
  enriched?: Anime;
  index: number;
  nowSec: number | null;
  onEdit: (entry: LibraryEntry) => void;
}

export function PosterCard({
  entry,
  enriched,
  index,
  nowSec,
  onEdit,
}: PosterCardProps) {
  const title = entry.title || enriched?.title || `Anime #${entry.anilist_id}`;
  const imageUrl = entry.image_url || enriched?.image || null;
  const format = entry.format || enriched?.format || 'TV';
  const displayScore = entry.rating ?? entry.score ?? enriched?.score ?? null;
  const statusMeta = STATUS_META[entry.status];
  const nextEpLabel = formatNextEpCountdown(
    enriched?.nextEpisode,
    nowSec,
    entry.status === 'completed',
  );

  const staggerStyle =
    index < 12 ? ({ '--d': `${index * 60}ms` } as CSSProperties) : undefined;

  return (
    <article
      style={staggerStyle}
      className={cn('ax-card group relative flex flex-col', index < 12 && 'ax-up')}
    >
      <div className="ax-poster-wrap relative">
        <Link
          href={`/anime/${entry.anilist_id}`}
          className="block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ax-violet)]"
        >
          <PosterVisual
            title={title}
            imageUrl={imageUrl}
            sizes="(max-width: 700px) 50vw, 18vw"
            priority={index < 6}
          />
        </Link>

        {/* Top-left Score Badge */}
        {typeof displayScore === 'number' && displayScore > 0 && (
          <span className="pointer-events-none absolute top-2.5 left-2.5 z-10 rounded-full border border-[var(--ax-line)] bg-[rgba(10,10,15,0.65)] px-[9px] py-1 text-[0.72rem] font-semibold text-[var(--ax-text)] backdrop-blur-[6px] tabular-nums">
            <span className="text-[#fbbf24]">★</span> {displayScore.toFixed(1)}
          </span>
        )}

        {/* Top-right Status Badge */}
        <span
          className="pointer-events-none absolute top-2.5 right-2.5 z-10 rounded-full px-[9px] py-1 text-[0.72rem] font-semibold tracking-[0.05em] backdrop-blur-[6px]"
          style={{
            color: statusMeta.color,
            backgroundColor: statusMeta.bg,
            border: `1px solid ${statusMeta.border}`,
          }}
        >
          {statusMeta.label}
        </span>
      </div>

      <Link
        href={`/anime/${entry.anilist_id}`}
        className="mt-3 px-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ax-violet)]"
      >
        <h3 className="line-clamp-2 text-[0.95rem] font-semibold leading-[1.25] text-[var(--ax-text)] transition-colors group-hover:text-[var(--ax-accent)]">
          {title}
        </h3>
        <p className="mt-[3px] text-[0.78rem] text-[var(--ax-muted)]">{format}</p>
      </Link>

      <div className="mt-[7px] flex items-center justify-between gap-2 px-0.5">
        {nextEpLabel ? (
          <span className="inline-block rounded-full border border-[rgba(124,58,237,0.38)] bg-[rgba(124,58,237,0.16)] px-2.5 py-1 text-[0.7rem] font-semibold tracking-[0.08em] text-[var(--ax-accent)] tabular-nums">
            {nextEpLabel}
          </span>
        ) : (
          <span />
        )}

        <button
          type="button"
          aria-label={`Edit notes and status for ${title}`}
          onClick={() => onEdit(entry)}
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--ax-line)] bg-[var(--ax-card)] text-[var(--ax-muted)] transition-colors hover:border-[var(--ax-violet)] hover:text-[var(--ax-text)] cursor-pointer"
        >
          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
