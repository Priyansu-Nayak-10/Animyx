'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Bookmark, Star, Trash2 } from 'lucide-react';
import { useLibrary, type WishlistEntry } from '@/components/providers/LibraryProvider';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { cn } from '@/lib/utils';

type WishlistTab = 'all' | 'upcoming' | 'airing' | 'finished';
type WishlistSort = 'added' | 'title' | 'score';

function classifyAiring(raw: string | null): {
  bucket: Exclude<WishlistTab, 'all'>;
  label: string;
  colorClass: string;
} {
  const val = (raw || '').toLowerCase();
  if (val === 'airing' || val.includes('currently') || val === 'releasing') {
    return {
      bucket: 'airing',
      label: 'Airing',
      colorClass: 'border-status-watching/40 bg-status-watching/15 text-status-watching',
    };
  }
  if (val.includes('not yet')) {
    return {
      bucket: 'upcoming',
      label: 'Upcoming',
      colorClass: 'border-status-plan/40 bg-status-plan/15 text-status-plan',
    };
  }
  return {
    bucket: 'finished',
    label: 'Finished',
    colorClass: 'border-status-completed/40 bg-status-completed/15 text-status-completed',
  };
}

function getStatusLine(item: WishlistEntry, bucket: Exclude<WishlistTab, 'all'>): string {
  if (bucket === 'upcoming') return 'Upcoming release';
  if (bucket === 'airing') {
    return item.episodes_total ? `Airing (${item.episodes_total} eps)` : 'Currently airing';
  }
  return item.episodes_total ? `All ${item.episodes_total} episodes out` : 'Finished airing';
}

export default function WishlistPage() {
  const { wishlist, dataLoading, moveWishlistToLibrary, toggleWishlist } = useLibrary();
  const [tab, setTab] = useState<WishlistTab>('all');
  const [sortBy, setSortBy] = useState<WishlistSort>('added');

  const items = useMemo(() => Array.from(wishlist.values()), [wishlist]);

  const counts = useMemo(() => {
    const map: Record<WishlistTab, number> = { all: items.length, upcoming: 0, airing: 0, finished: 0 };
    for (const item of items) {
      map[classifyAiring(item.airing_status).bucket] += 1;
    }
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    const list = items.filter((item) => {
      if (tab === 'all') return true;
      return classifyAiring(item.airing_status).bucket === tab;
    });

    list.sort((a, b) => {
      if (sortBy === 'title') return (a.title || '').localeCompare(b.title || '');
      if (sortBy === 'score') return (b.score ?? 0) - (a.score ?? 0);
      return new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime();
    });
    return list;
  }, [items, tab, sortBy]);

  if (dataLoading && items.length === 0) {
    return <AnimeRowSkeleton count={8} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text">Wishlist</h1>
          <p className="text-sm text-muted">Save upcoming and interesting anime to watch later.</p>
        </div>

        <select
          aria-label="Sort wishlist"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as WishlistSort)}
          className="h-11 rounded-xl border border-border bg-surface px-3.5 text-xs font-medium text-text"
        >
          <option value="added">Sort: Release / Added</option>
          <option value="score">Sort: Highest Score</option>
          <option value="title">Sort: Title (A–Z)</option>
        </select>
      </div>

      {/* Tabs with counts */}
      <div role="tablist" aria-label="Wishlist filter tabs" className="flex flex-wrap gap-2">
        {(
          [
            { key: 'all', label: 'All' },
            { key: 'upcoming', label: 'Upcoming' },
            { key: 'airing', label: 'Airing' },
            { key: 'finished', label: 'Finished' },
          ] as const
        ).map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setTab(t.key)}
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors cursor-pointer tabular-nums',
                active
                  ? 'accent-gradient border-transparent text-white shadow-sm'
                  : 'border-border bg-surface text-muted hover:text-text',
              )}
            >
              <span>{t.label}</span>
              <span className="rounded-full bg-black/25 px-2 py-0.5 text-xs">{counts[t.key]}</span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="flex min-h-[42vh] flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface p-8 text-center">
          <Bookmark className="mb-3 h-8 w-8 text-muted" aria-hidden="true" />
          <h2 className="font-heading text-lg font-semibold text-text">
            {items.length === 0 ? 'Your wishlist is empty' : 'No anime in this filter'}
          </h2>
          <p className="mt-1 text-sm text-muted">
            Save upcoming or interesting anime from Discover or any detail page.
          </p>
          <Link
            href="/discover"
            className="accent-gradient mt-4 inline-flex min-h-11 items-center rounded-xl px-5 text-sm font-semibold text-white"
          >
            Explore Discover
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((item) => {
            const title = item.title || `Anime #${item.anilist_id}`;
            const statusMeta = classifyAiring(item.airing_status);
            const statusLine = getStatusLine(item, statusMeta.bucket);

            return (
              <div
                key={item.anilist_id}
                className="flex flex-col overflow-hidden rounded-[18px] border border-border bg-surface"
              >
                <div className="relative aspect-[2/3] w-full bg-elevated">
                  <Link href={`/anime/${item.anilist_id}`} className="block h-full w-full">
                    {item.image_url ? (
                      <Image
                        src={item.image_url}
                        alt={title}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-muted">
                        No poster
                      </div>
                    )}
                  </Link>

                  {/* Top-left Status & Score */}
                  <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md ${statusMeta.colorClass}`}
                    >
                      {statusMeta.label}
                    </span>
                    {typeof item.score === 'number' && item.score > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-bg/85 px-2.5 py-0.5 text-[11px] font-semibold text-text backdrop-blur-md tabular-nums">
                        <Star className="h-3 w-3 fill-status-plan text-status-plan" aria-hidden="true" />
                        {item.score.toFixed(1)}
                      </span>
                    )}
                  </div>

                  {/* Top-right Remove button (44px) */}
                  <button
                    type="button"
                    aria-label={`Remove ${title} from wishlist`}
                    onClick={() => void toggleWishlist(item.anilist_id)}
                    className="absolute top-2 right-2 flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-white/15 bg-bg/80 text-status-dropped backdrop-blur-md transition-colors hover:bg-status-dropped/20 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>

                  {/* Bottom Format pill */}
                  {item.format && (
                    <span className="absolute bottom-2.5 left-2.5 rounded-full bg-bg/85 px-2.5 py-0.5 text-[11px] font-medium text-text backdrop-blur-md">
                      {item.format}
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="space-y-2">
                    <Link
                      href={`/anime/${item.anilist_id}`}
                      className="line-clamp-2 font-heading text-sm font-semibold text-text hover:text-accent"
                    >
                      {title}
                    </Link>

                    <p className="text-xs font-medium text-accent">{statusLine}</p>

                    {item.genres && item.genres.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.genres.slice(0, 3).map((g) => (
                          <span
                            key={g}
                            className="rounded-full border border-border bg-elevated px-2 py-0.5 text-[10px] text-muted"
                          >
                            {g}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void moveWishlistToLibrary(item.anilist_id, 'plan_to_watch')}
                    className="accent-gradient flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold text-white cursor-pointer"
                  >
                    <span>Move to library</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
