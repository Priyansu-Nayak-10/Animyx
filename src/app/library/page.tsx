'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bell, BellOff, Bookmark, Edit3, LayoutGrid, List, Search, X } from 'lucide-react';
import type { Anime, AnimeStatus } from '@/lib/anilist/types';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { useLibrary, type LibraryEntry } from '@/components/providers/LibraryProvider';
import { LIBRARY_STATUSES, type LibraryStatus } from '@/components/ui/StatusBadge';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  Button,
  Card,
  IconButton,
  Input,
  SegmentedControl,
  Select,
  StatCard,
} from '@/components/ui/primitives';
import { LibraryRowCard } from '@/components/tracking/LibraryRowCard';
import { LibraryEditModal } from '@/components/tracking/LibraryEditModal';
import { cn } from '@/lib/utils';

type SortKey = 'updated' | 'title' | 'rating' | 'progress';

function entryToAnime(entry: LibraryEntry): Anime {
  const status = (entry.airing_status as AnimeStatus | null) || 'Finished';
  return {
    id: entry.anilist_id,
    malId: entry.mal_id ?? null,
    title: entry.title || `Anime #${entry.anilist_id}`,
    titleRomaji: entry.title || `Anime #${entry.anilist_id}`,
    image: entry.image_url || '',
    banner: null,
    synopsis: '',
    score: entry.score ?? null,
    format: entry.format ?? null,
    episodes: entry.episodes_total ?? null,
    duration: entry.duration_minutes ?? null,
    status,
    rawStatus: null,
    season: null,
    year: null,
    genres: entry.genres ?? [],
    studios: [],
    nextEpisode: null,
  };
}

function LibraryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, authLoading, entries, dataLoading, updateLibraryEntry, removeLibraryEntry, toggleBell } = useLibrary();

  const rawTab = searchParams.get('tab') as LibraryStatus | null;
  const activeTab: LibraryStatus =
    rawTab && LIBRARY_STATUSES.some((s) => s.value === rawTab) ? rawTab : 'watching';

  const [view, setView] = useState<'list' | 'grid'>('list');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('updated');
  const [tagFilter, setTagFilter] = useState('');
  const [editingEntry, setEditingEntry] = useState<LibraryEntry | null>(null);
  const [removingEntry, setRemovingEntry] = useState<LibraryEntry | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem('animyx:library-view');
    if (saved === 'grid' || saved === 'list') {
      const raf = window.requestAnimationFrame(() => setView(saved));
      return () => window.cancelAnimationFrame(raf);
    }
  }, []);

  const toggleView = (next: 'list' | 'grid') => {
    setView(next);
    window.localStorage.setItem('animyx:library-view', next);
  };

  const allEntries = useMemo(() => Array.from(entries.values()), [entries]);

  const counts = useMemo(() => {
    const map: Record<LibraryStatus, number> = {
      watching: 0,
      completed: 0,
      plan_to_watch: 0,
      dropped: 0,
    };
    for (const e of allEntries) map[e.status] += 1;
    return map;
  }, [allEntries]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const e of allEntries) {
      for (const t of e.tags ?? []) set.add(t);
    }
    return Array.from(set).sort();
  }, [allEntries]);

  const totalEpisodesWatched = useMemo(
    () => allEntries.reduce((sum, e) => sum + (e.progress || 0), 0),
    [allEntries],
  );

  const meanScore = useMemo(() => {
    const rated = allEntries.filter((e) => typeof e.rating === 'number' && e.rating > 0);
    if (rated.length === 0) return null;
    const sum = rated.reduce((acc, e) => acc + (e.rating ?? 0), 0);
    return (sum / rated.length).toFixed(1);
  }, [allEntries]);

  const timeWatchedLabel = useMemo(() => {
    const totalMins = allEntries.reduce(
      (sum, e) => sum + (e.progress || 0) * (e.duration_minutes || 24),
      0,
    );
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  }, [allEntries]);

  const STATUS_DOT: Record<LibraryStatus, string> = {
    watching: 'bg-status-watching',
    completed: 'bg-status-completed',
    plan_to_watch: 'bg-status-plan',
    dropped: 'bg-status-dropped',
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allEntries.filter((e) => {
      if (e.status !== activeTab) return false;
      if (q && !(e.title || `anime #${e.anilist_id}`).toLowerCase().includes(q)) return false;
      if (tagFilter && !(e.tags ?? []).includes(tagFilter)) return false;
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'title') return (a.title || '').localeCompare(b.title || '');
      if (sortBy === 'rating') return (b.rating ?? 0) - (a.rating ?? 0);
      if (sortBy === 'progress') return (b.progress ?? 0) - (a.progress ?? 0);
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });
    return list;
  }, [allEntries, activeTab, search, tagFilter, sortBy]);

  if ((authLoading || dataLoading) && allEntries.length === 0) {
    return <AnimeRowSkeleton count={6} />;
  }

  if (!user) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text">Library</h1>
          <p className="text-sm text-muted">Track episodes, ratings, and personal notes.</p>
        </div>
        <EmptyState
          icon={Bookmark}
          title="Sign in to view your library"
          message="Your tracked anime, episode progress, and ratings are saved to your account."
          actionLabel="Sign in"
          actionHref="/login?next=/library"
          secondaryActionLabel="Create account"
          secondaryActionHref="/signup"
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text">Library</h1>
          <p className="text-sm text-muted">Track episodes, ratings, and personal notes.</p>
        </div>

        <SegmentedControl
          ariaLabel="Library view mode"
          value={view}
          onChange={toggleView}
          options={[
            { value: 'list', label: 'List', icon: <List className="h-4 w-4" aria-hidden="true" /> },
            { value: 'grid', label: 'Grid', icon: <LayoutGrid className="h-4 w-4" aria-hidden="true" /> },
          ]}
        />
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Total anime" value={allEntries.length} />
        <StatCard label="Episodes" value={totalEpisodesWatched} />
        <StatCard label="Mean score" value={meanScore ?? '—'} />
        <StatCard label="Time watched" value={timeWatchedLabel} />
      </div>

      {/* 4 Status Tabs with Colored Dots & Live Counts */}
      <div role="tablist" aria-label="Library status tabs" className="flex gap-2 overflow-x-auto pb-1">
        {LIBRARY_STATUSES.map((tab) => {
          const active = tab.value === activeTab;
          return (
            <button
              key={tab.value}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => router.replace(`/library?tab=${tab.value}`, { scroll: false })}
              className={cn(
                'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer tabular-nums',
                active
                  ? 'accent-gradient border-transparent text-white shadow-md'
                  : 'border-border bg-card text-muted hover:text-text',
              )}
            >
              <span className={cn('h-2 w-2 rounded-full', active ? 'bg-white' : STATUS_DOT[tab.value])} />
              <span>{tab.label}</span>
              <span className="rounded-full bg-black/25 px-2 py-0.5 text-xs">{counts[tab.value]}</span>
            </button>
          );
        })}
      </div>

      {/* Toolbar */}
      <Card className="grid gap-3 p-3 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-muted" aria-hidden="true" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your library..."
            aria-label="Search within library"
            className="pl-10 text-xs"
          />
        </div>

        <Select
          aria-label="Sort library"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
        >
          <option value="updated">Sort: Recently updated</option>
          <option value="title">Sort: Title</option>
          <option value="rating">Sort: Rating</option>
          <option value="progress">Sort: Progress</option>
        </Select>

        <Select
          aria-label="Filter by tag"
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value)}
        >
          <option value="">All tags</option>
          {allTags.map((t) => (
            <option key={t} value={t}>#{t}</option>
          ))}
        </Select>
      </Card>

      {/* Entries */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title={`No anime in ${LIBRARY_STATUSES.find((s) => s.value === activeTab)?.label}`}
          message="Discover new series and add them to your library."
          actionLabel="Browse Discover"
          actionHref="/discover"
        />
      ) : view === 'grid' ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {filtered.map((entry, idx) => {
            const total = entry.episodes_total || 0;
            const pct = total > 0 ? Math.min(100, Math.round((entry.progress / total) * 100)) : 0;
            const isWatchingAiring =
              entry.status === 'watching' &&
              (entry.airing_status === 'Airing' || entry.airing_status === 'RELEASING');
            const bellOn = entry.notify_episodes ?? true;
            const title = entry.title || `Anime #${entry.anilist_id}`;

            return (
              <AnimeCard
                key={entry.anilist_id}
                anime={entryToAnime(entry)}
                index={idx}
                compact
                footerSlot={
                  <div className="mt-1.5 space-y-1.5 px-0.5">
                    <div className="h-1 w-full overflow-hidden rounded-full bg-elevated">
                      <div
                        className="accent-gradient h-full transition-all"
                        style={{ width: `${total ? pct : 0}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] text-muted tabular-nums">
                        Ep {entry.progress}
                        {total ? ` / ${total}` : ''}
                      </span>
                      <div className="flex items-center gap-1">
                        {isWatchingAiring && (
                          <button
                            type="button"
                            aria-label={bellOn ? `Mute episode alerts for ${title}` : `Enable episode alerts for ${title}`}
                            onClick={() => void toggleBell(entry.anilist_id)}
                            className={cn(
                              'flex h-7 w-7 items-center justify-center rounded-lg border transition-colors cursor-pointer',
                              bellOn
                                ? 'border-accent/50 bg-accent-tint text-accent'
                                : 'border-border bg-elevated text-muted hover:text-text',
                            )}
                          >
                            {bellOn ? <Bell className="h-3.5 w-3.5 fill-current" /> : <BellOff className="h-3.5 w-3.5" />}
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Edit ${title}`}
                          onClick={() => setEditingEntry(entry)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-elevated text-muted hover:text-text cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                }
              />
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((entry) => (
            <LibraryRowCard
              key={entry.anilist_id}
              entry={entry}
              onUpdate={updateLibraryEntry}
              onEdit={setEditingEntry}
              onConfirmRemove={setRemovingEntry}
            />
          ))}
        </div>
      )}

      {/* Edit Notes / Tags Sheet */}
      {editingEntry && (
        <LibraryEditModal
          entry={editingEntry}
          onClose={() => setEditingEntry(null)}
          onSave={async (malId, patch) => {
            await updateLibraryEntry(malId, patch);
          }}
        />
      )}

      {/* In-app Remove Confirmation */}
      {removingEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm remove anime"
        >
          <div className="w-full max-w-sm rounded-2xl border border-border bg-elevated p-6 shadow-2xl">
            <div className="mb-3 flex items-start justify-between">
              <h2 className="font-heading text-lg font-semibold text-text">Remove from library?</h2>
              <IconButton variant="subtle" aria-label="Close" onClick={() => setRemovingEntry(null)}>
                <X className="h-4 w-4" />
              </IconButton>
            </div>
            <p className="text-sm text-muted">
              Remove <span className="font-medium text-text">{removingEntry.title || `Anime #${removingEntry.anilist_id}`}</span> from your library?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setRemovingEntry(null)}>
                Cancel
              </Button>
              <Button
                variant="danger-solid"
                onClick={() => {
                  const id = removingEntry.anilist_id;
                  setRemovingEntry(null);
                  void removeLibraryEntry(id);
                }}
              >
                Remove
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LibraryPage() {
  return (
    <Suspense fallback={<AnimeRowSkeleton count={6} />}>
      <LibraryContent />
    </Suspense>
  );
}
