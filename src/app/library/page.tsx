'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bookmark, LayoutGrid, List, Search, X } from 'lucide-react';
import type { Anime, AnimeStatus } from '@/lib/anilist/types';
import { getBatchedAnimeCardsAction } from '@/lib/actions/library';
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
  StatCard,
} from '@/components/ui/primitives';
import { Dropdown } from '@/components/ui/Dropdown';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { LibraryRowCard } from '@/components/tracking/LibraryRowCard';
import { LibraryEditModal } from '@/components/tracking/LibraryEditModal';
import { MyListsPanel } from '@/components/tracking/MyListsPanel';

type SortKey = 'updated' | 'title' | 'rating';
type LibraryTab = 'watching' | 'plan_to_watch' | 'completed' | 'lists';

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
  const { user, authLoading, entries, lists, dataLoading, updateLibraryEntry, removeLibraryEntry } =
    useLibrary();

  const rawTab = searchParams.get('tab');
  const activeTab: LibraryTab =
    rawTab === 'lists'
      ? 'lists'
      : rawTab && LIBRARY_STATUSES.some((s) => s.value === rawTab)
        ? (rawTab as Exclude<LibraryTab, 'lists'>)
        : 'watching';

  const [view, setView] = useState<'list' | 'grid'>('list');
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

  const STATUS_DOT: Record<Exclude<LibraryTab, 'lists'>, string> = {
    watching: 'bg-status-watching',
    completed: 'bg-status-completed',
    plan_to_watch: 'bg-status-plan',
  };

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

  const tabItems: Array<TabItem<LibraryTab>> = [
    ...LIBRARY_STATUSES.map((s) => ({
      key: s.value as Exclude<LibraryTab, 'lists'>,
      label: s.label,
      count: counts[s.value],
      dotClassName: STATUS_DOT[s.value as Exclude<LibraryTab, 'lists'>],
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
      <div className="space-y-6">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text sm:text-3xl">Library</h1>
          <p className="text-sm text-muted">Track anime, ratings, personal notes, and custom lists.</p>
        </div>
        <Tabs
          ariaLabel="Library tabs"
          items={tabItems}
          activeKey={activeTab}
          onChange={(tab) => router.replace(`/library?tab=${tab}`, { scroll: false })}
        />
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
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text sm:text-3xl">Library</h1>
          <p className="text-sm text-muted">Track anime, ratings, personal notes, and custom lists.</p>
        </div>

        {activeTab !== 'lists' && (
          <SegmentedControl
            ariaLabel="Library view mode"
            value={view}
            onChange={toggleView}
            options={[
              { value: 'list', label: 'List', icon: <List className="h-4 w-4" aria-hidden="true" /> },
              { value: 'grid', label: 'Grid', icon: <LayoutGrid className="h-4 w-4" aria-hidden="true" /> },
            ]}
          />
        )}
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Total anime" value={allEntries.length} />
        <StatCard label="Watching" value={counts.watching} />
        <StatCard label="Completed" value={counts.completed} />
        <StatCard label="Mean score" value={meanScore ?? '—'} />
      </div>

      {/* Shared Tabs */}
      <Tabs
        ariaLabel="Library tabs"
        items={tabItems}
        activeKey={activeTab}
        onChange={(tab) => router.replace(`/library?tab=${tab}`, { scroll: false })}
      />

      {activeTab === 'lists' ? (
        <MyListsPanel />
      ) : (
        <>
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

            <Dropdown
              ariaLabel="Sort library"
              value={sortBy}
              onChange={(val) => setSortBy(val as SortKey)}
              options={[
                { value: 'updated', label: 'Sort: Recently updated' },
                { value: 'title', label: 'Sort: Title' },
                { value: 'rating', label: 'Sort: Rating' },
              ]}
              triggerClassName="h-11 w-full rounded-[11px]"
            />

            <Dropdown
              ariaLabel="Filter by tag"
              value={tagFilter}
              onChange={setTagFilter}
              options={[
                { value: '', label: 'All tags' },
                ...allTags.map((t) => ({ value: t, label: `#${t}` })),
              ]}
              triggerClassName="h-11 w-full rounded-[11px]"
            />
          </Card>

          {/* Entries */}
          {filtered.length === 0 ? (
            <EmptyState
              icon={Bookmark}
              title={EMPTY_MESSAGES[activeTab].title}
              message={EMPTY_MESSAGES[activeTab].message}
              actionLabel="Find something in Discover"
              actionHref="/discover"
            />
          ) : view === 'grid' ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {filtered.map((entry, idx) => (
                <AnimeCard
                  key={entry.anilist_id}
                  anime={enrichedMap[entry.anilist_id] ?? entryToAnime(entry)}
                  index={idx}
                  compact
                />
              ))}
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
