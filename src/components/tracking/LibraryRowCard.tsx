'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Bell, BellOff, Check, Edit3, Minus, Plus, Star, Trash2 } from 'lucide-react';
import { LIBRARY_STATUSES, StatusBadge, type LibraryStatus } from '@/components/ui/StatusBadge';
import { useLibrary, type LibraryEntry } from '@/components/providers/LibraryProvider';
import { cn } from '@/lib/utils';

interface LibraryRowCardProps {
  entry: LibraryEntry;
  view: 'list' | 'grid';
  onUpdate: (
    malId: number,
    patch: Partial<Pick<LibraryEntry, 'status' | 'progress' | 'rating' | 'tags' | 'notes'>>,
  ) => Promise<void>;
  onEdit: (entry: LibraryEntry) => void;
  onConfirmRemove: (entry: LibraryEntry) => void;
}

export function LibraryRowCard({
  entry,
  view,
  onUpdate,
  onEdit,
  onConfirmRemove,
}: LibraryRowCardProps) {
  const { toggleBell } = useLibrary();
  const [localProgress, setLocalProgress] = useState(entry.progress);
  const [prevEntryProgress, setPrevEntryProgress] = useState(entry.progress);
  const isWatchingAiring =
    entry.status === 'watching' &&
    (entry.airing_status === 'Airing' || entry.airing_status === 'RELEASING');
  const bellOn = entry.notify_episodes ?? true;
  const [askComplete, setAskComplete] = useState(false);
  const timerRef = useRef<number | null>(null);

  if (entry.progress !== prevEntryProgress) {
    setPrevEntryProgress(entry.progress);
    setLocalProgress(entry.progress);
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const total = entry.episodes_total || 0;
  const pct = total > 0 ? Math.min(100, Math.round((localProgress / total) * 100)) : 0;
  const title = entry.title || `Anime #${entry.anilist_id}`;

  const scheduleProgressSave = (nextEp: number, nextStatus: LibraryStatus) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      void onUpdate(entry.anilist_id, { progress: nextEp, status: nextStatus });
    }, 400);
  };

  const handleStep = (delta: number) => {
    const nextEp = Math.max(0, total > 0 ? Math.min(total, localProgress + delta) : localProgress + delta);
    if (nextEp === localProgress) return;
    setLocalProgress(nextEp);

    const nextStatus: LibraryStatus =
      delta > 0 && entry.status === 'plan_to_watch' ? 'watching' : entry.status;

    if (delta > 0 && total > 0 && nextEp >= total && entry.status !== 'completed') {
      setAskComplete(true);
    } else {
      setAskComplete(false);
    }

    scheduleProgressSave(nextEp, nextStatus);
  };

  if (view === 'grid') {
    const statusDotColor: Record<LibraryStatus, string> = {
      watching: 'bg-status-watching',
      completed: 'bg-status-completed',
      plan_to_watch: 'bg-status-plan',
      dropped: 'bg-status-dropped',
    };

    return (
      <div className="flex flex-col overflow-hidden rounded-[18px] border border-border bg-surface transition-colors hover:border-accent/50">
        <Link href={`/anime/${entry.anilist_id}`} className="relative aspect-[2/3] w-full bg-elevated">
          {entry.image_url ? (
            <Image
              src={entry.image_url}
              alt={title}
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 18vw"
              className="object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-muted">No poster</div>
          )}
          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-bg/85 px-2.5 py-1 backdrop-blur-md">
            <span
              className={cn('h-2 w-2 rounded-full', statusDotColor[entry.status])}
              aria-label={`Status: ${entry.status}`}
            />
            <span className="text-[11px] font-medium text-text">
              {LIBRARY_STATUSES.find((s) => s.value === entry.status)?.label}
            </span>
          </div>
          {entry.rating && (
            <div className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-bg/85 px-2.5 py-1 text-[11px] font-semibold text-text tabular-nums backdrop-blur-md">
              <Star className="h-3 w-3 fill-status-plan text-status-plan" aria-hidden="true" />
              {entry.rating}
            </div>
          )}
        </Link>

        {/* Progress bar directly under poster */}
        <div className="h-1.5 w-full bg-elevated">
          <div className="accent-gradient h-full transition-all" style={{ width: `${total ? pct : 0}%` }} />
        </div>

        <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
          <div className="space-y-1">
            <Link href={`/anime/${entry.anilist_id}`} className="line-clamp-2 text-sm font-semibold text-text hover:text-accent">
              {title}
            </Link>
            <p className="text-[11px] text-muted tabular-nums">
              Ep {localProgress}{total ? ` / ${total}` : ''}{total > 0 ? ` • ${pct}%` : ''}
            </p>
          </div>

          <div className="flex items-center justify-between gap-1.5 pt-1">
            <button
              type="button"
              aria-label={`Add 1 episode to ${title}`}
              onClick={() => handleStep(1)}
              className="accent-gradient inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl px-3 text-xs font-semibold text-white transition-opacity hover:opacity-95 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>+1 ep</span>
            </button>
            {isWatchingAiring && (
              <button
                type="button"
                aria-label={bellOn ? `Mute episode alerts for ${title}` : `Enable episode alerts for ${title}`}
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
              aria-label={`Edit ${title}`}
              onClick={() => onEdit(entry)}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-elevated text-muted hover:text-text cursor-pointer"
            >
              <Edit3 className="h-4 w-4" />
            </button>
          </div>

          {askComplete && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-status-completed/30 bg-status-completed/10 px-2.5 py-2 text-xs">
              <span className="text-status-completed">Mark Completed?</span>
              <button
                type="button"
                onClick={() => {
                  setAskComplete(false);
                  void onUpdate(entry.anilist_id, { status: 'completed', progress: localProgress });
                }}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-status-completed px-2.5 font-semibold text-bg cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" /> Yes
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-border/80">
      <div className="flex flex-col gap-4 md:flex-row md:items-center">
        {/* Poster + Title */}
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <Link href={`/anime/${entry.anilist_id}`} className="relative h-20 w-14 shrink-0 overflow-hidden rounded-xl bg-elevated">
            {entry.image_url && (
              <Image src={entry.image_url} alt={title} fill sizes="56px" className="object-cover" />
            )}
          </Link>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/anime/${entry.anilist_id}`} className="truncate text-sm font-semibold text-text hover:text-accent">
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

        {/* Progress Bar */}
        <div className="w-full space-y-1.5 md:w-56">
          <div className="flex items-center justify-between text-xs text-muted tabular-nums">
            <span>Episode {localProgress} / {total || '?'}</span>
            {total > 0 && <span>{pct}%</span>}
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-elevated">
            <div
              className={cn('accent-gradient h-full transition-all duration-200')}
              style={{ width: `${total ? pct : 0}%` }}
            />
          </div>
        </div>

        {/* Steppers + Rating + Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-label="Decrease episode"
            onClick={() => handleStep(-1)}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-elevated text-text hover:border-accent/50 cursor-pointer"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Increase episode"
            onClick={() => handleStep(1)}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-elevated text-text hover:border-accent/50 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
          </button>

          <select
            aria-label={`Rating for ${title}`}
            value={entry.rating ?? ''}
            onChange={(e) => void onUpdate(entry.anilist_id, { rating: e.target.value ? Number(e.target.value) : null })}
            className="h-11 rounded-xl border border-border bg-bg px-2.5 text-xs text-text tabular-nums"
          >
            <option value="">★ —</option>
            {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>★ {n}</option>
            ))}
          </select>

          <select
            aria-label={`Status for ${title}`}
            value={entry.status}
            onChange={(e) => void onUpdate(entry.anilist_id, { status: e.target.value as LibraryStatus })}
            className="h-11 rounded-xl border border-border bg-bg px-2.5 text-xs text-text"
          >
            {LIBRARY_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>

          {isWatchingAiring && (
            <button
              type="button"
              aria-label={bellOn ? `Mute episode alerts for ${title}` : `Enable episode alerts for ${title}`}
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

      {askComplete && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-status-completed/30 bg-status-completed/10 px-4 py-2.5 text-xs">
          <span className="font-medium text-status-completed">
            You reached episode {total}. Mark {title} as Completed?
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setAskComplete(false)}
              className="min-h-9 rounded-lg border border-border bg-surface px-3 text-muted cursor-pointer"
            >
              Keep Watching
            </button>
            <button
              type="button"
              onClick={() => {
                setAskComplete(false);
                void onUpdate(entry.anilist_id, { status: 'completed', progress: localProgress });
              }}
              className="min-h-9 rounded-lg bg-status-completed px-3 font-semibold text-bg cursor-pointer"
            >
              Mark Completed
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
