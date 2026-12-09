'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Bell, BellOff, Edit3, Trash2 } from 'lucide-react';
import { StatusBadge, type LibraryStatus } from '@/components/ui/StatusBadge';
import { getAllowedStatuses, getStatusLabel } from '@/lib/libraryStatus';
import { useLibrary, type LibraryEntry } from '@/components/providers/LibraryProvider';
import { cn } from '@/lib/utils';

interface LibraryRowCardProps {
  entry: LibraryEntry;
  onUpdate: (
    malId: number,
    patch: Partial<Pick<LibraryEntry, 'status' | 'rating' | 'tags' | 'notes'>>,
  ) => Promise<void>;
  onEdit: (entry: LibraryEntry) => void;
  onConfirmRemove: (entry: LibraryEntry) => void;
}

export function LibraryRowCard({
  entry,
  onUpdate,
  onEdit,
  onConfirmRemove,
}: LibraryRowCardProps) {
  const { toggleBell } = useLibrary();
  const isWatchingAiring =
    entry.status === 'watching' &&
    (entry.airing_status === 'Airing' || entry.airing_status === 'RELEASING');
  const bellOn = entry.notify_episodes ?? true;
  const total = entry.episodes_total || 0;
  const title = entry.title || `Anime #${entry.anilist_id}`;

  return (
    <div className="rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-border/80">
      <div className="flex flex-col gap-4 md:flex-row md:items-center">
        {/* Poster + Title */}
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <Link
            href={`/anime/${entry.anilist_id}`}
            className="relative h-20 w-14 shrink-0 overflow-hidden rounded-xl bg-elevated"
          >
            {entry.image_url && (
              <Image src={entry.image_url} alt={title} fill sizes="56px" className="object-cover" />
            )}
          </Link>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/anime/${entry.anilist_id}`}
                className="truncate text-sm font-semibold text-text hover:text-accent"
              >
                {title}
              </Link>
              <StatusBadge status={entry.status} />
            </div>
            <p className="text-xs text-muted tabular-nums">
              {entry.format || 'TV'} • {total ? `${total} eps` : 'Ongoing'}
              {entry.tags.length > 0 && ` • ${entry.tags.map((t) => `#${t}`).join(' ')}`}
            </p>
          </div>
        </div>

        {/* Rating + Status + Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={`Rating for ${title}`}
            value={entry.rating ?? ''}
            onChange={(e) =>
              void onUpdate(entry.anilist_id, {
                rating: e.target.value ? Number(e.target.value) : null,
              })
            }
            className="h-11 rounded-xl border border-border bg-bg px-2.5 text-xs text-text tabular-nums"
          >
            <option value="">★ —</option>
            {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                ★ {n}
              </option>
            ))}
          </select>

          <select
            aria-label={`Status for ${title}`}
            value={entry.status}
            onChange={(e) =>
              void onUpdate(entry.anilist_id, { status: e.target.value as LibraryStatus })
            }
            className="h-11 rounded-xl border border-border bg-bg px-2.5 text-xs text-text"
          >
            {getAllowedStatuses(entry.airing_status).map((s) => (
              <option key={s} value={s}>
                {getStatusLabel(s)}
              </option>
            ))}
          </select>

          {isWatchingAiring && (
            <button
              type="button"
              aria-label={
                bellOn ? `Mute episode alerts for ${title}` : `Enable episode alerts for ${title}`
              }
              title={bellOn ? 'Episode alerts on' : 'Episode alerts muted'}
              onClick={() => void toggleBell(entry.anilist_id)}
              className={cn(
                'flex min-h-11 min-w-11 items-center justify-center rounded-xl border cursor-pointer transition-colors',
                bellOn
                  ? 'border-accent/50 bg-accent-tint text-accent'
                  : 'border-border bg-elevated text-muted hover:text-text',
              )}
            >
              {bellOn ? <Bell className="h-4 w-4 fill-current" /> : <BellOff className="h-4 w-4" />}
            </button>
          )}

          <button
            type="button"
            aria-label={`Edit notes and tags for ${title}`}
            onClick={() => onEdit(entry)}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-elevated text-muted hover:text-text cursor-pointer"
          >
            <Edit3 className="h-4 w-4" />
          </button>

          <button
            type="button"
            aria-label={`Remove ${title}`}
            onClick={() => onConfirmRemove(entry)}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-elevated text-status-dropped hover:bg-status-dropped/10 cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
