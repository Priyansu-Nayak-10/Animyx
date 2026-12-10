'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bookmark, X } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import { getBatchedAnimeCardsAction } from '@/lib/actions/library';
import { useLibrary, type LibraryEntry } from '@/components/providers/LibraryProvider';
import { LIBRARY_STATUSES, type LibraryStatus } from '@/components/ui/StatusBadge';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button, IconButton } from '@/components/ui/primitives';
import { LibraryEditModal } from '@/components/tracking/LibraryEditModal';
import { MyListsPanel } from '@/components/tracking/MyListsPanel';
import { LibraryHero } from '@/components/library/LibraryHero';
import { StatCards } from '@/components/library/StatCards';
import { StatusTabs, type StatusTabItem } from '@/components/library/StatusTabs';
import { LibraryToolbar } from '@/components/library/LibraryToolbar';
import { LibraryGrid } from '@/components/library/LibraryGrid';
import { LibraryList } from '@/components/library/LibraryList';
import { LibraryEmptyState } from '@/components/library/LibraryEmptyState';
import type { LibraryTab, SortKey } from '@/components/library/libraryUtils';

const EMPTY_MESSAGES: Record<Exclude<LibraryTab, 'lists'>, { title: string; message: string }> = {
  watching: {
    title: 'Nothing in Watching yet',
    message: 'Find something airing or finished in Discover to start tracking.',
  },
  plan_to_watch: {
    title: 'Nothing in Plan to Watch yet',
    message: 'Save upcoming or future picks from Discover and Calendar.',
  },
  completed: {
    title: 'Nothing in Completed yet',
    message: 'Mark finished anime as Completed to build your history and insights.',
  },
};

const STATUS_DOT: Record<Exclude<LibraryTab, 'lists'>, string> = {
  watching: '#c4b5fd',
  plan_to_watch: '#fbbf24',
  completed: '#4ade80',
};

function LibraryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, authLoading, entries, lists, dataLoading, updateLibraryEntry, removeLibraryEntry } =
    useLibrary();

  const rawTab = searchParams.get('tab');
  const activeTab: LibraryTab =
    rawTab === 'lists'
      ? 'lists'
      : rawTab && LIBRARY_STATUSES.some((s) => s.value === rawTab)
        ? (rawTab as Exclude<LibraryTab, 'lists'>)
        : 'watching';

  const [view, setView] = useState<'list' | 'grid'>('grid');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('updated');
  const [tagFilter, setTagFilter] = useState('');
  const [editingEntry, setEditingEntry] = useState<LibraryEntry | null>(null);
  const [removingEntry, setRemovingEntry] = useState<LibraryEntry | null>(null);
  const [enrichedMap, setEnrichedMap] = useState<Record<number, Anime>>({});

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

  const meanScore = useMemo(() => {
    const rated = allEntries.filter((e) => typeof e.rating === 'number' && e.rating > 0);
    if (rated.length === 0) return null;
    const sum = rated.reduce((acc, e) => acc + (e.rating ?? 0), 0);
    return (sum / rated.length).toFixed(1);
  }, [allEntries]);

  const filtered = useMemo(() => {
    if (activeTab === 'lists') return [];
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
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });
    return list;
  }, [allEntries, activeTab, search, tagFilter, sortBy]);

  const filteredIdsKey = filtered.map((e) => e.anilist_id).join(',');

  useEffect(() => {
    if (activeTab === 'lists' || !filteredIdsKey) return;
    let cancelled = false;
    const ids = filteredIdsKey.split(',').map(Number).filter(Boolean);
    void getBatchedAnimeCardsAction(ids).then((map) => {
      if (!cancelled) setEnrichedMap((prev) => ({ ...prev, ...map }));
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab, filteredIdsKey]);

  const tabItems: StatusTabItem[] = [
    ...LIBRARY_STATUSES.map((s) => ({
      key: s.value as Exclude<LibraryTab, 'lists'>,
      label: s.label,
      count: counts[s.value],
      dotColor: STATUS_DOT[s.value as Exclude<LibraryTab, 'lists'>],
    })),
    {
      key: 'lists',
      label: 'My Lists',
      count: lists.length,
    },
  ];

  if ((authLoading || dataLoading) && allEntries.length === 0) {
    return <AnimeRowSkeleton count={6} />;
  }

  if (!user) {
    return (
      <div className="theme-anime -mx-4 pb-14 sm:mx-0 sm:w-full">
        <LibraryHero view={view} onViewChange={toggleView} showViewToggle={false} />
        <StatusTabs
          items={tabItems}
          activeKey={activeTab}
          onChange={(tab) => router.replace(`/library?tab=${tab}`, { scroll: false })}
        />
        <div className="mt-6">
          <EmptyState
            icon={Bookmark}
            title={activeTab === 'lists' ? 'Sign in to view your lists' : 'Sign in to view your library'}
            message="Your tracked anime, ratings, and custom lists are saved to your account."
            actionLabel="Sign in"
            actionHref={`/login?next=/library?tab=${activeTab}`}
            secondaryActionLabel="Create account"
            secondaryActionHref="/signup"
          />
        </div>
      </div>
    );
  }

  const hasFilters = Boolean(search.trim() || tagFilter);
  const animationKey = `${activeTab}-${view}`;

  return (
    <div className="theme-anime -mx-4 pb-14 sm:mx-0 sm:w-full">
      <LibraryHero
        view={view}
        onViewChange={toggleView}
        showViewToggle={activeTab !== 'lists'}
      />

      <StatCards
        total={allEntries.length}
        watching={counts.watching}
        completed={counts.completed}
        meanScore={meanScore}
      />

      <StatusTabs
        items={tabItems}
        activeKey={activeTab}
        onChange={(tab) => router.replace(`/library?tab=${tab}`, { scroll: false })}
      />

      {activeTab === 'lists' ? (
        <div className="mt-6">
          <MyListsPanel />
        </div>
      ) : (
        <>
          <LibraryToolbar
            search={search}
            onSearchChange={setSearch}
            sortBy={sortBy}
            onSortChange={setSortBy}
            tagFilter={tagFilter}
            onTagChange={setTagFilter}
            allTags={allTags}
          />

          {filtered.length === 0 ? (
            <div className="mt-[26px]">
              {hasFilters ? (
                <LibraryEmptyState
                  variant="filtered"
                  onClearFilters={() => {
                    setSearch('');
                    setTagFilter('');
                  }}
                />
              ) : (
                <LibraryEmptyState
                  variant="emptyTab"
                  title={EMPTY_MESSAGES[activeTab].title}
                  message={EMPTY_MESSAGES[activeTab].message}
                />
              )}
            </div>
          ) : view === 'grid' ? (
            <LibraryGrid
              entries={filtered}
              enrichedMap={enrichedMap}
              animationKey={animationKey}
              onEdit={setEditingEntry}
            />
          ) : (
            <LibraryList
              entries={filtered}
              enrichedMap={enrichedMap}
              animationKey={animationKey}
              onUpdate={updateLibraryEntry}
              onEdit={setEditingEntry}
              onConfirmRemove={setRemovingEntry}
            />
          )}
        </>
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

      {/* Confirm Remove Dialog */}
      {removingEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm removal"
        >
          <div className="w-full max-w-sm rounded-2xl border border-border bg-elevated p-6 shadow-2xl">
            <div className="mb-3 flex items-start justify-between">
              <h2 className="font-heading text-lg font-semibold text-text">Remove from library?</h2>
              <IconButton variant="subtle" aria-label="Close" onClick={() => setRemovingEntry(null)}>
                <X className="h-4 w-4" />
              </IconButton>
            </div>
            <p className="text-sm text-muted">
              Remove <span className="font-medium text-text">{removingEntry.title || 'this anime'}</span> from your library?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setRemovingEntry(null)}>
                Cancel
              </Button>
              <Button
                variant="danger-solid"
                onClick={async () => {
                  const target = removingEntry;
                  setRemovingEntry(null);
                  await removeLibraryEntry(target.anilist_id);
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
