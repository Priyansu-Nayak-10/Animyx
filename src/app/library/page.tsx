'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bookmark, LayoutGrid, List, Search, X } from 'lucide-react';
import { useLibrary, type LibraryEntry } from '@/components/providers/LibraryProvider';
import { LIBRARY_STATUSES, type LibraryStatus } from '@/components/ui/StatusBadge';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { EmptyState } from '@/components/ui/EmptyState';
import { LibraryRowCard } from '@/components/tracking/LibraryRowCard';
import { LibraryEditModal } from '@/components/tracking/LibraryEditModal';
import { cn } from '@/lib/utils';

type SortKey = 'updated' | 'title' | 'rating' | 'progress';

function LibraryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, authLoading, entries, dataLoading, updateLibraryEntry, removeLibraryEntry } = useLibrary();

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
    if (saved === 'grid' || saved === 'list') setView(saved);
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
          <h1 className="font-heading text-2xl font-bold text-[#F2F2F7]">Library</h1>
          <p className="text-sm text-[#9A9AB0]">Track episodes, ratings, and personal notes.</p>
        </div>
        <EmptyState
          icon={Bookmark}
          title="Sign in to view your library"
          message="Your tracked anime, episode progress, and ratings are saved to your account."
          actionLabel="Sign in"
          actionHref="/login?next=/library"
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#F2F2F7]">Library</h1>
          <p className="text-sm text-[#9A9AB0]">Track episodes, ratings, and personal notes.</p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[#2A2A38] bg-[#14141C] p-1">
          <button
            type="button"
            aria-label="List view"
            aria-pressed={view === 'list'}
            onClick={() => toggleView('list')}
            className={cn(
              'flex min-h-10 min-w-10 items-center justify-center rounded-lg cursor-pointer',
              view === 'list' ? 'bg-[#1C1C27] text-[#A78BFA]' : 'text-[#9A9AB0]',
            )}
          >
            <List className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Grid view"
            aria-pressed={view === 'grid'}
            onClick={() => toggleView('grid')}
            className={cn(
              'flex min-h-10 min-w-10 items-center justify-center rounded-lg cursor-pointer',
              view === 'grid' ? 'bg-[#1C1C27] text-[#A78BFA]' : 'text-[#9A9AB0]',
            )}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">Total anime</p>
          <p className="mt-1 font-heading text-xl font-bold text-text tabular-nums">{allEntries.length}</p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">Episodes</p>
          <p className="mt-1 font-heading text-xl font-bold text-text tabular-nums">{totalEpisodesWatched}</p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">Mean score</p>
          <p className="mt-1 font-heading text-xl font-bold text-text tabular-nums">{meanScore ?? '—'}</p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">Time watched</p>
          <p className="mt-1 font-heading text-xl font-bold text-text tabular-nums">{timeWatchedLabel}</p>
        </div>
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
                'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors cursor-pointer tabular-nums',
                active
                  ? 'accent-gradient border-transparent text-white shadow-md'
                  : 'border-[#2A2A38] bg-[#14141C] text-[#9A9AB0] hover:text-[#F2F2F7]',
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
      <div className="grid gap-3 rounded-2xl border border-[#2A2A38] bg-[#14141C] p-3 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#9A9AB0]" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your library..."
            aria-label="Search within library"
            className="h-11 w-full rounded-xl border border-[#2A2A38] bg-[#0B0B10] pr-3 pl-10 text-xs text-[#F2F2F7] placeholder:text-[#9A9AB0]"
          />
        </div>

        <select
          aria-label="Sort library"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          className="h-11 rounded-xl border border-[#2A2A38] bg-[#0B0B10] px-3 text-xs text-[#F2F2F7]"
        >
          <option value="updated">Sort: Recently updated</option>
          <option value="title">Sort: Title</option>
          <option value="rating">Sort: Rating</option>
          <option value="progress">Sort: Progress</option>
        </select>

        <select
          aria-label="Filter by tag"
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value)}
          className="h-11 rounded-xl border border-[#2A2A38] bg-[#0B0B10] px-3 text-xs text-[#F2F2F7]"
        >
          <option value="">All tags</option>
          {allTags.map((t) => (
            <option key={t} value={t}>#{t}</option>
          ))}
        </select>
      </div>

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
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {filtered.map((entry) => (
            <LibraryRowCard
              key={entry.anilist_id}
              entry={entry}
              view="grid"
              onUpdate={updateLibraryEntry}
              onEdit={setEditingEntry}
              onConfirmRemove={setRemovingEntry}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((entry) => (
            <LibraryRowCard
              key={entry.anilist_id}
              entry={entry}
              view="list"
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
          <div className="w-full max-w-sm rounded-2xl border border-[#2A2A38] bg-[#1C1C27] p-6 shadow-2xl">
            <div className="mb-3 flex items-start justify-between">
              <h2 className="font-heading text-lg font-semibold text-[#F2F2F7]">Remove from library?</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setRemovingEntry(null)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[#9A9AB0] hover:bg-white/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm text-[#9A9AB0]">
              Remove <span className="font-medium text-[#F2F2F7]">{removingEntry.title || `Anime #${removingEntry.anilist_id}`}</span> from your library?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRemovingEntry(null)}
                className="min-h-11 rounded-xl border border-[#2A2A38] bg-[#14141C] px-4 text-sm text-[#9A9AB0] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = removingEntry.anilist_id;
                  setRemovingEntry(null);
                  void removeLibraryEntry(id);
                }}
                className="min-h-11 rounded-xl bg-[#F87171] px-4 text-sm font-semibold text-[#0B0B10] cursor-pointer"
              >
                Remove
              </button>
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
