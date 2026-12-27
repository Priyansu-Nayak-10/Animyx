'use client';

import type { CSSProperties } from 'react';
import Link from 'next/link';
import { Bell, BellOff, Edit3, Trash2 } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import { useLibrary, type LibraryEntry } from '@/components/providers/LibraryProvider';
import { useDubStatus } from '@/lib/dubs/useDubStatus';
import { SubDubBadges, hasAnimeReleasedEpisode } from '@/components/ui/CardStatusBadge';
import { AddToListMenu } from '@/components/anime/AddToListMenu';
import { Dropdown } from '@/components/ui/Dropdown';
import { cn } from '@/lib/utils';
import { PosterVisual } from './PosterVisual';
import { formatNextEpCountdown, getReleaseBadgeMeta } from './libraryUtils';

interface LibraryRowProps {
  entry: LibraryEntry;
  enriched?: Anime;
  index: number;
  nowSec: number | null;
  onUpdate: (
    anilistId: number,
    patch: Partial<Pick<LibraryEntry, 'status' | 'rating' | 'tags' | 'notes'>>,
  ) => Promise<void>;
  onEdit: (entry: LibraryEntry) => void;
  onConfirmRemove: (entry: LibraryEntry) => void;
}

export function LibraryRow({
  entry,
  enriched,
  index,
  nowSec,
  onUpdate,
  onEdit,
  onConfirmRemove,
}: LibraryRowProps) {
  const { toggleBell } = useLibrary();
  const dubStatus = useDubStatus(enriched?.malId ?? entry.mal_id);
  const hasSub = hasAnimeReleasedEpisode({
    rawStatus: enriched?.rawStatus,
    status: enriched?.status ?? entry.airing_status,
    nextEpisode: enriched?.nextEpisode,
    nowSec,
  });
  const hasDub = dubStatus === 'full' || dubStatus === 'partial';
  const title = entry.title || enriched?.title || `Anime #${entry.anilist_id}`;
  const imageUrl = entry.image_url || enriched?.image || null;
  const format = entry.format || enriched?.format || 'TV';
  const displayScore = entry.rating ?? entry.score ?? enriched?.score ?? null;
  const releaseBadge = getReleaseBadgeMeta(
    enriched?.status ?? entry.airing_status,
    enriched?.rawStatus,
  );
  const nextEpLabel = formatNextEpCountdown(
    enriched?.nextEpisode,
    nowSec,
    entry.status === 'completed',
  );
  const airingCountdown = nextEpLabel && nextEpLabel !== 'Completed' ? nextEpLabel : null;

  const isWatchingAiring =
    entry.status === 'watching' &&
    (entry.airing_status === 'Airing' || entry.airing_status === 'RELEASING');
  const bellOn = entry.notify_episodes ?? true;

  const staggerStyle =
    index < 12 ? ({ '--d': `${index * 60}ms` } as CSSProperties) : undefined;

  return (
    <article
      style={staggerStyle}
      className={cn(
        'ax-row grid grid-cols-[44px_1fr] items-center gap-3 py-3 pr-4 pl-[20px] sm:grid-cols-[52px_1fr] lg:grid-cols-[52px_1fr_auto] sm:gap-4 sm:pl-[22px]',
        index < 12 && 'ax-up',
      )}
    >
      {/* Cut-corner small poster */}
      <Link
        href={`/anime/${entry.anilist_id}`}
        className="w-[44px] sm:w-[52px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ax-violet)]"
      >
        <PosterVisual
          title={title}
          imageUrl={imageUrl}
          sizes="52px"
          small
          priority={index < 6}
        />
      </Link>

      {/* Title + format + tag chips */}
      <div className="min-w-0">
        <Link
          href={`/anime/${entry.anilist_id}`}
          className="block truncate text-base font-medium text-[var(--ax-text)] hover:text-[var(--ax-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ax-violet)]"
        >
          {title}
        </Link>
        <div className="mt-[5px] flex flex-wrap items-center gap-2 text-[0.78rem] text-[var(--ax-muted)]">
          <span>{format === 'TV_SHORT' ? 'TV Short' : format}</span>
          <SubDubBadges hasSub={hasSub} hasDub={hasDub} compact />
          {entry.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-white/[0.06] px-[9px] py-[2px] text-[0.68rem] text-[#b9b5d6]"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>

      {/* Right metadata + parity actions */}
      <div className="col-span-full flex flex-wrap items-center gap-2.5 lg:col-span-1 lg:justify-end">
        {typeof displayScore === 'number' && displayScore > 0 && (
          <span className="rounded-full border border-[var(--ax-line)] bg-[rgba(10,10,15,0.65)] px-[9px] py-1 text-[0.72rem] font-semibold text-[var(--ax-text)] tabular-nums">
            <span className="text-[#fbbf24]">★</span> {displayScore.toFixed(1)}
          </span>
        )}

        {releaseBadge && (
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-[0.04em]"
            style={{
              color: releaseBadge.color,
              backgroundColor: releaseBadge.bg,
              border: `1px solid ${releaseBadge.border}`,
            }}
          >
            {releaseBadge.label}
          </span>
        )}

        {airingCountdown && (
          <span className="rounded-full border border-[rgba(124,58,237,0.38)] bg-[rgba(124,58,237,0.16)] px-2.5 py-1 text-[0.7rem] font-semibold tracking-[0.08em] text-[var(--ax-accent)] tabular-nums">
            {airingCountdown}
          </span>
        )}

        {/* Parity controls: Rating, Status, Bell, Edit, Remove */}
        <Dropdown
          ariaLabel={`Rating for ${title}`}
          value={entry.rating ? String(entry.rating) : ''}
          onChange={(val) =>
            void onUpdate(entry.anilist_id, {
              rating: val ? Number(val) : null,
            })
          }
          searchable={false}
          options={[
            { value: '', label: '★ —' },
            ...[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => ({
              value: String(n),
              label: `★ ${n}`,
            })),
          ]}
          triggerClassName="h-9 rounded-xl border-[var(--ax-line)] bg-[#0d0d15] px-2.5 text-xs tabular-nums"
        />

        <AddToListMenu
          anilistId={entry.anilist_id}
          airingStatus={entry.airing_status}
          variant="badge"
          triggerClassName="h-9 rounded-xl px-3"
          onEdit={() => onEdit(entry)}
        />

        {isWatchingAiring && (
          <button
            type="button"
            aria-label={
              bellOn ? `Mute episode alerts for ${title}` : `Enable episode alerts for ${title}`
            }
            title={bellOn ? 'Episode alerts on' : 'Episode alerts muted'}
            onClick={() => void toggleBell(entry.anilist_id)}
            className={cn(
              'flex h-9 w-9 items-center justify-center rounded-xl border transition-colors cursor-pointer',
              bellOn
                ? 'border-[rgba(124,58,237,0.5)] bg-[rgba(124,58,237,0.16)] text-[var(--ax-accent)]'
                : 'border-[var(--ax-line)] bg-[#0d0d15] text-[var(--ax-muted)] hover:text-[var(--ax-text)]',
            )}
          >
            {bellOn ? <Bell className="h-4 w-4 fill-current" /> : <BellOff className="h-4 w-4" />}
          </button>
        )}

        <button
          type="button"
          aria-label={`Edit notes and tags for ${title}`}
          onClick={() => onEdit(entry)}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--ax-line)] bg-[#0d0d15] text-[var(--ax-muted)] transition-colors hover:border-[var(--ax-violet)] hover:text-[var(--ax-text)] cursor-pointer"
        >
          <Edit3 className="h-4 w-4" />
        </button>

        <button
          type="button"
          aria-label={`Remove ${title} from library`}
          onClick={() => onConfirmRemove(entry)}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--ax-line)] bg-[#0d0d15] text-[var(--ax-muted)] transition-colors hover:border-[#7f1d1d] hover:text-[#fca5a5] cursor-pointer"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </article>
  );
}
