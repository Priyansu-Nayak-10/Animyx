'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Check,
  ExternalLink,
  Heart,
  LayoutGrid,
  LayoutList,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  getEntityFollowsAction,
  getEntityWorksAction,
  toggleEntityFollowAction,
} from '@/lib/actions';
import {
  canAddWorkToLibrary,
  isUpcomingWork,
  matchesCreatorFilter,
  sortEntityWorks,
  type CreatorRoleFilter,
  type EntityWorkItem,
  type EntityWorkSort,
  type StudioOrCreatorItem,
} from '@/lib/anilist/studios';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { PageHero } from '@/components/ui/PageHero';
import { useToast } from '@/components/ui/Toast';
import { getStatusLabel, type LibraryStatus } from '@/lib/libraryStatus';
import { cn } from '@/lib/utils';

const LEADERBOARD_LIMIT = 16;
const WORKS_PAGE_SIZE = 8;

const CREATOR_FILTERS: Array<{ key: CreatorRoleFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'voice', label: 'Voice actors' },
  { key: 'manga', label: 'Manga creators' },
  { key: 'director', label: 'Directors' },
];

const SORT_OPTIONS: Array<{ key: EntityWorkSort; label: string }> = [
  { key: 'new', label: 'Newest' },
  { key: 'top', label: 'Top rated' },
  { key: 'popular', label: 'Popular' },
];

interface LoadedWorksEntry {
  works: EntityWorkItem[];
  isCompleteList: boolean;
  totalWorks: number;
  fetched: boolean;
  error?: string;
}

function formatFavs(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

function getMonogram(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function formatMediaFormat(format: string | null | undefined): string {
  if (!format) return 'TV';
  return format.replace(/_/g, ' ');
}

function getEntityCacheKey(kind: 'studios' | 'creators', id: number): string {
  return `${kind}:${id}`;
}

function LibraryStatusBadge({ status }: { status: LibraryStatus }) {
  const tone =
    status === 'completed'
      ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
      : status === 'watching'
        ? 'border-purple-400/50 bg-purple-500/25 text-purple-100'
        : status === 'plan_to_watch'
          ? 'border-cyan-400/45 bg-cyan-500/20 text-cyan-200'
          : 'border-rose-400/45 bg-rose-500/20 text-rose-200';
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] font-bold backdrop-blur-md',
        tone,
      )}
    >
      {getStatusLabel(status)}
    </span>
  );
}

export function StudiosClient({
  studios,
  creators,
  embeddedKind,
}: {
  studios: StudioOrCreatorItem[];
  creators: StudioOrCreatorItem[];
  embeddedKind?: 'studios' | 'creators';
}) {
  const { user, entries, saveLibraryStatus, openSignInPrompt } = useLibrary();
  const { showToast } = useToast();

  const [localKind, setLocalKind] = useState<'studios' | 'creators'>('studios');
  const kind = embeddedKind ?? localKind;

  const [query, setQuery] = useState('');
  const [creatorFilter, setCreatorFilter] = useState<CreatorRoleFilter>('all');
  const [selectedId, setSelectedId] = useState<number | null>(
    (kind === 'studios' ? studios[0]?.id : creators[0]?.id) ?? null,
  );
  const [formatFilter, setFormatFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<EntityWorkSort>('new');
  const [cardLayout, setCardLayout] = useState<'grid' | 'compact'>('grid');
  const [visibleCount, setVisibleCount] = useState(WORKS_PAGE_SIZE);
  const [modalWork, setModalWork] = useState<EntityWorkItem | null>(null);

  // Per-entity full works cache (populated from SSR for #1, then on-demand via server action)
  const [worksCache, setWorksCache] = useState<Record<string, LoadedWorksEntry>>(() => {
    const initial: Record<string, LoadedWorksEntry> = {};
    for (const s of studios) {
      if (s.isCompleteList !== undefined || s.works.length > 0) {
        initial[getEntityCacheKey('studios', s.id)] = {
          works: s.works,
          isCompleteList: Boolean(s.isCompleteList),
          totalWorks: s.totalWorks ?? s.works.length,
          fetched: s.isCompleteList !== undefined,
        };
      }
    }
    for (const c of creators) {
      if (c.isCompleteList !== undefined || c.works.length > 0) {
        initial[getEntityCacheKey('creators', c.id)] = {
          works: c.works,
          isCompleteList: Boolean(c.isCompleteList),
          totalWorks: c.totalWorks ?? c.works.length,
          fetched: c.isCompleteList !== undefined,
        };
      }
    }
    return initial;
  });
  const fetchedKeysRef = useRef<Set<string>>(
    new Set(
      [
        ...studios
          .filter((s) => s.isCompleteList !== undefined)
          .map((s) => getEntityCacheKey('studios', s.id)),
        ...creators
          .filter((c) => c.isCompleteList !== undefined)
          .map((c) => getEntityCacheKey('creators', c.id)),
      ],
    ),
  );
  const inFlightKeysRef = useRef<Set<string>>(new Set());
  const [loadingEntityKey, setLoadingEntityKey] = useState<string | null>(null);
  const [followedKeys, setFollowedKeys] = useState<Set<string>>(new Set());
  const [followPending, setFollowPending] = useState(false);
  const [addingIds, setAddingIds] = useState<Set<number>>(new Set());

  const searchInputRef = useRef<HTMLInputElement>(null);

  // "/" keyboard shortcut to focus search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && modalWork) {
        setModalWork(null);
        return;
      }
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalWork]);

  // Load persisted entity_follows for logged-in user
  useEffect(() => {
    if (!user) return;
    let active = true;
    void getEntityFollowsAction().then((res) => {
      if (!active) return;
      const next = new Set<string>();
      for (const row of res.data) {
        next.add(
          getEntityCacheKey(
            row.entity_type === 'studio' ? 'studios' : 'creators',
            row.entity_id,
          ),
        );
      }
      setFollowedKeys(next);
    });
    return () => {
      active = false;
    };
  }, [user]);

  const pool = kind === 'studios' ? studios : creators;

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    const roleFiltered =
      kind === 'creators'
        ? pool.filter((item) => matchesCreatorFilter(item.occupations, creatorFilter))
        : pool;

    const searchFiltered = q
      ? roleFiltered.filter(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            (item.nativeName && item.nativeName.toLowerCase().includes(q)),
        )
      : roleFiltered;

    return searchFiltered.slice(0, LEADERBOARD_LIMIT);
  }, [pool, kind, creatorFilter, query]);

  const activeItem = useMemo(() => {
    return (
      filteredList.find((item) => item.id === selectedId) ??
      filteredList[0] ??
      null
    );
  }, [filteredList, selectedId]);

  const activeRank = useMemo(() => {
    if (!activeItem) return 1;
    const idx = filteredList.findIndex((item) => item.id === activeItem.id);
    return idx >= 0 ? idx + 1 : 1;
  }, [filteredList, activeItem]);

  const activeKey = activeItem ? getEntityCacheKey(kind, activeItem.id) : null;
  const activeLoaded = activeKey ? worksCache[activeKey] : undefined;

  const loadEntityWorks = useCallback(
    async (targetKind: 'studios' | 'creators', item: StudioOrCreatorItem, force = false) => {
      const key = getEntityCacheKey(targetKind, item.id);
      if (!force && (fetchedKeysRef.current.has(key) || inFlightKeysRef.current.has(key))) {
        return;
      }

      inFlightKeysRef.current.add(key);
      setLoadingEntityKey(key);
      try {
        const res = await getEntityWorksAction({
          kind: targetKind,
          id: item.id,
          occupations: item.occupations,
        });
        fetchedKeysRef.current.add(key);
        setWorksCache((prev) => ({
          ...prev,
          [key]: {
            works: res.works.length > 0 ? res.works : prev[key]?.works ?? [],
            isCompleteList: res.isCompleteList,
            totalWorks: res.totalWorks || prev[key]?.totalWorks || 0,
            fetched: true,
            error: res.error,
          },
        }));
      } finally {
        inFlightKeysRef.current.delete(key);
        setLoadingEntityKey((curr) => (curr === key ? null : curr));
      }
    },
    [],
  );

  // Automatically load full filmography/roles for the active item when needed
  useEffect(() => {
    if (!activeItem || !activeKey) return;
    if (fetchedKeysRef.current.has(activeKey) || inFlightKeysRef.current.has(activeKey)) {
      return;
    }
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadEntityWorks(kind, activeItem);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeItem, activeKey, kind, loadEntityWorks]);

  const activeWorks = useMemo(() => activeLoaded?.works ?? [], [activeLoaded]);

  const availableFormats = useMemo(() => {
    const present = new Set<string>();
    for (const w of activeWorks) {
      if (w.format) present.add(w.format);
    }
    const preferred = ['TV', 'MOVIE', 'OVA', 'ONA', 'SPECIAL', 'TV_SHORT'];
    const ordered = preferred.filter((f) => present.has(f));
    return ['All', ...ordered];
  }, [activeWorks]);

  const filteredAndSortedWorks = useMemo(() => {
    const byFormat =
      formatFilter === 'All'
        ? activeWorks
        : activeWorks.filter((w) => (w.format || 'TV') === formatFilter);
    return sortEntityWorks(byFormat, sortBy);
  }, [activeWorks, formatFilter, sortBy]);

  const visibleWorks = useMemo(
    () => filteredAndSortedWorks.slice(0, visibleCount),
    [filteredAndSortedWorks, visibleCount],
  );

  const completedCount = useMemo(() => {
    let count = 0;
    for (const w of activeWorks) {
      if (entries.get(w.id)?.status === 'completed') {
        count += 1;
      }
    }
    return count;
  }, [activeWorks, entries]);

  const avgScore = useMemo(() => {
    const rated = activeWorks.filter((w) => typeof w.score === 'number' && w.score > 0);
    if (rated.length === 0) return null;
    const sum = rated.reduce((acc, w) => acc + (w.score ?? 0), 0);
    return (sum / rated.length).toFixed(1);
  }, [activeWorks]);

  const peakHit = useMemo(() => {
    const rated = activeWorks.filter((w) => typeof w.score === 'number' && w.score > 0);
    if (rated.length === 0) return null;
    const top = [...rated].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
    return top ? `${top.title} (${top.score?.toFixed(1)})` : null;
  }, [activeWorks]);

  const maxFav = filteredList[0]?.favourites || 1;
  const isFollowed = Boolean(user && activeKey && followedKeys.has(activeKey));
  const isLoadingActive = Boolean(activeKey && loadingEntityKey === activeKey && activeWorks.length === 0);

  const handleSelectEntity = (id: number) => {
    setSelectedId(id);
    setFormatFilter('All');
    setVisibleCount(WORKS_PAGE_SIZE);
  };

  const handleSwitchKind = (next: 'studios' | 'creators') => {
    setLocalKind(next);
    setQuery('');
    setCreatorFilter('all');
    setFormatFilter('All');
    setVisibleCount(WORKS_PAGE_SIZE);
    const nextPool = next === 'studios' ? studios : creators;
    setSelectedId(nextPool[0]?.id ?? null);
  };

  const handleCreatorFilterChange = (next: CreatorRoleFilter) => {
    setCreatorFilter(next);
    setFormatFilter('All');
    setVisibleCount(WORKS_PAGE_SIZE);
    const nextFiltered = pool.filter((item) => matchesCreatorFilter(item.occupations, next));
    setSelectedId(nextFiltered[0]?.id ?? null);
  };

  const handleToggleFollow = async () => {
    if (!activeItem || !activeKey || followPending) return;
    if (!user) {
      openSignInPrompt();
      return;
    }

    setFollowPending(true);
    try {
      const res = await toggleEntityFollowAction({
        entityType: kind === 'studios' ? 'studio' : 'creator',
        entityId: activeItem.id,
        entityName: activeItem.name,
        entityImage: activeItem.image ?? null,
      });

      if (res.error) {
        showToast(res.error, 'error');
        return;
      }

      setFollowedKeys((prev) => {
        const next = new Set(prev);
        if (res.following) next.add(activeKey);
        else next.delete(activeKey);
        return next;
      });
      showToast(
        res.following
          ? `Now following ${activeItem.name}`
          : `Unfollowed ${activeItem.name}`,
        'info',
      );
    } finally {
      setFollowPending(false);
    }
  };

  const handleAddToLibrary = async (work: EntityWorkItem) => {
    if (!canAddWorkToLibrary(entries, work.id)) {
      showToast(`"${work.title}" is already in your Library`, 'info');
      return;
    }
    if (!user) {
      openSignInPrompt();
      return;
    }
    if (addingIds.has(work.id)) return;

    setAddingIds((prev) => new Set(prev).add(work.id));
    try {
      await saveLibraryStatus(work.id, 'plan_to_watch', {
        title: work.title,
        image_url: work.image || null,
        format: work.format,
        episodes_total: work.episodes,
        duration_minutes: work.duration,
        score: work.score,
        genres: work.genres,
        airing_status: work.status,
        year: work.year,
      });
    } finally {
      setAddingIds((prev) => {
        const next = new Set(prev);
        next.delete(work.id);
        return next;
      });
    }
  };

  if (pool.length === 0) {
    return (
      <div className="rounded-3xl border border-purple-400/20 bg-[#110D1E] p-10 text-center space-y-3">
        <p className="text-base font-semibold text-white">
          Can&apos;t load {kind === 'studios' ? 'studios' : 'creators'} right now
        </p>
        <p className="text-xs text-slate-400">
          AniList may be temporarily unavailable. Please try refreshing the page in a moment.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="theme-anime space-y-3">
        {!embeddedKind && (
          <PageHero
            title="Studios & Creators"
            subtitle="Find who made the anime you love"
            kanji="夢"
          />
        )}

        {/* Local Tab Switcher (only if rendered standalone) */}
        {!embeddedKind && (
          <div role="tablist" aria-label="Studios or Creators" className="flex items-center gap-2.5">
            {(['studios', 'creators'] as const).map((tabKey) => (
              <button
                key={tabKey}
                type="button"
                role="tab"
                aria-selected={kind === tabKey}
                onClick={() => handleSwitchKind(tabKey)}
                className={cn(
                  'rounded-xl border px-[18px] py-2.5 text-sm font-medium transition-all cursor-pointer',
                  kind === tabKey
                    ? 'border-transparent bg-[image:var(--ax-brand)] text-white shadow-[0_6px_22px_rgba(192,38,211,0.45)]'
                    : 'border-[var(--ax-line)] bg-[var(--ax-card)] text-[#b9b5d6] hover:border-[var(--ax-violet)] hover:text-[var(--ax-text)]',
                )}
              >
                {tabKey === 'studios' ? 'Studios' : 'Creators'}
              </button>
            ))}
          </div>
        )}

        {/* Search Bar with "/" Shortcut Hint & Clear Button */}
        <div className="flex h-12 w-full items-center rounded-2xl border border-purple-400/20 bg-[#110D1E]/95 px-4 transition-all focus-within:border-[#A855F7]/70 focus-within:shadow-[0_0_24px_rgba(168,85,247,0.18)] hover:bg-[#151026]">
          <Search className="mr-3 h-4 w-4 shrink-0 text-[#C084FC]" aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={kind === 'studios' ? 'Search studios...' : 'Search creators...'}
            aria-label={kind === 'studios' ? 'Search studios' : 'Search creators'}
            className="w-full bg-transparent pr-2 text-sm text-white placeholder-slate-400 focus:outline-none"
          />
          {query.trim().length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                searchInputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-300 transition hover:bg-purple-500/30 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd
              onClick={() => searchInputRef.current?.focus()}
              title="Press / to search"
              className="hidden h-6 shrink-0 cursor-pointer items-center justify-center rounded-md border border-purple-400/25 bg-[#08060F] px-2 font-mono text-[11px] font-semibold text-slate-400 select-none sm:inline-flex"
            >
              /
            </kbd>
          )}
        </div>

        {/* Creator Role Filter Pills (separate row below Search bar) */}
        {kind === 'creators' && (
          <div
            role="group"
            aria-label="Filter creators by occupation"
            className="flex flex-wrap gap-2"
          >
            {CREATOR_FILTERS.map((cf) => {
              const active = creatorFilter === cf.key;
              return (
                <button
                  key={cf.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleCreatorFilterChange(cf.key)}
                  className={cn(
                    'min-h-[40px] rounded-full border px-4 text-[13px] font-semibold transition-all cursor-pointer',
                    active
                      ? 'border-purple-300/40 bg-gradient-to-r from-[#A855F7] to-[#D946EF] text-white shadow-[0_0_20px_rgba(168,85,247,0.35)]'
                      : 'border-[rgba(192,132,252,0.3)] bg-[#110D1E] text-white hover:border-purple-400/60 hover:bg-[#19132E]',
                  )}
                >
                  {cf.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Split Layout */}
      <div className="theme-anime flex flex-col items-start gap-6 lg:flex-row xl:gap-7">
        {/* Ranked Leaderboard: Swipeable strip on mobile, Sticky sidebar on desktop */}
        <aside className="w-full shrink-0 self-start lg:sticky lg:top-5 lg:w-[300px] xl:w-[320px]">
          <div className="flex flex-col rounded-3xl border border-purple-300/15 bg-gradient-to-b from-[#151026]/90 to-[#110D1E]/95 p-4 shadow-[0_14px_36px_-10px_rgba(3,2,10,0.85)] sm:p-5 lg:max-h-[calc(100vh-112px)]">
            <div className="mb-3 flex shrink-0 items-center justify-between gap-2 border-b border-purple-400/15 pb-3">
              <h2 className="text-sm font-bold text-white sm:text-[15px]">
                {kind === 'studios' ? 'Most loved studios' : 'Most loved creators'}
              </h2>
              <span className="rounded-md border border-purple-400/30 bg-purple-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#C084FC]">
                {filteredList.length}
              </span>
            </div>

            {filteredList.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                No matches{query ? ` for "${query}"` : ''}
              </p>
            ) : (
              <>
                {/* Mobile: Horizontal swipeable strip (no nested vertical scroll) */}
                <div className="no-scrollbar flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1 lg:hidden">
                  {filteredList.map((item, idx) => {
                    const isActive = activeItem?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectEntity(item.id)}
                        className={cn(
                          'w-[210px] shrink-0 snap-start rounded-2xl border px-3 py-2.5 text-left transition-all cursor-pointer',
                          isActive
                            ? 'border-purple-400/55 bg-gradient-to-r from-[#A855F7]/25 to-[#D946EF]/10 text-white shadow-[0_0_16px_rgba(168,85,247,0.25)]'
                            : 'border-purple-400/15 bg-[#0B0816]/80 text-slate-300',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-ax-display text-sm font-bold text-[#C084FC]">
                            #{idx + 1}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-fuchsia-300">
                            ♥ {formatFavs(item.favourites)}
                          </span>
                        </div>
                        <div className="mt-1 truncate text-xs font-semibold text-white">
                          {item.name}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Desktop: Vertical scrollable list */}
                <div className="ax-schedule-scroll hidden flex-1 space-y-1 overflow-y-auto pr-1 lg:block">
                  {filteredList.map((item, idx) => {
                    const isActive = activeItem?.id === item.id;
                    const pct = Math.max(10, Math.round((item.favourites / maxFav) * 100));
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectEntity(item.id)}
                        className={cn(
                          'group w-full rounded-xl border px-2.5 py-2 text-left transition-all cursor-pointer',
                          isActive
                            ? 'border-purple-400/45 bg-gradient-to-r from-purple-500/25 to-fuchsia-500/10 text-white shadow-[inset_3px_0_0_#D946EF,0_8px_20px_-8px_rgba(168,85,247,0.35)]'
                            : 'border-transparent text-slate-300 hover:bg-white/[0.04] hover:text-white',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={cn(
                                'w-5 shrink-0 text-center font-ax-display text-base font-bold',
                                isActive
                                  ? 'text-[#F0ABFC]'
                                  : 'bg-gradient-to-b from-[#C084FC] to-[#A855F7] bg-clip-text text-transparent',
                              )}
                            >
                              {idx + 1}
                            </span>
                            <span className="truncate text-[13px] font-semibold">
                              {item.name}
                            </span>
                          </div>
                          <span
                            className={cn(
                              'inline-flex shrink-0 items-center gap-1 font-mono text-[10.5px] font-semibold',
                              isActive
                                ? 'text-fuchsia-200'
                                : 'text-purple-300/80 group-hover:text-fuchsia-300',
                            )}
                          >
                            <span aria-hidden="true" className="text-[#D946EF]">
                              ♥
                            </span>
                            {formatFavs(item.favourites)}
                          </span>
                        </div>
                        <div className="mt-1.5 ml-7 h-[2.5px] overflow-hidden rounded-full bg-white/[0.06]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#A855F7] to-[#D946EF] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </aside>

        {/* Right Main Content */}
        <main className="w-full min-w-0 flex-1 space-y-5">
          {activeItem ? (
            <>
              {/* Spotlight Hero Card */}
              <section className="relative overflow-hidden rounded-3xl border border-purple-400/25 bg-gradient-to-br from-[#231242] via-[#151026] to-[#1D0F30] p-6 shadow-[0_14px_36px_-10px_rgba(3,2,10,0.85)] sm:p-8">
                <div aria-hidden="true" className="ax-speed-lines pointer-events-none absolute inset-0" />
                <div
                  aria-hidden="true"
                  className="ax-halftone pointer-events-none absolute top-0 right-0 h-full w-72"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute right-6 -bottom-8 font-ax-kanji text-[140px] leading-none font-bold text-purple-300/[0.06] select-none sm:right-12 sm:text-[180px]"
                >
                  {kind === 'studios' ? '京' : '創'}
                </div>

                <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
                  <div className="flex min-w-0 items-start gap-4 sm:items-center sm:gap-5">
                    <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-purple-300/40 bg-gradient-to-br from-[#A855F7]/30 via-[#7E22CE]/40 to-[#110D1E] shadow-[0_0_24px_rgba(168,85,247,0.3)] sm:h-20 sm:w-20">
                      {activeItem.image ? (
                        <Image
                          src={activeItem.image}
                          alt={activeItem.name}
                          fill
                          unoptimized
                          sizes="80px"
                          className="object-cover"
                        />
                      ) : (
                        <span className="font-ax-display bg-gradient-to-br from-white to-[#F0ABFC] bg-clip-text text-2xl font-bold tracking-wider text-transparent sm:text-3xl">
                          {getMonogram(activeItem.name)}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-purple-400/35 bg-purple-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#C084FC] uppercase">
                          {activeItem.subtitle}
                        </span>
                        <span className="rounded-md border border-amber-400/35 bg-[#08060F]/80 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                          #{activeRank} MOST LOVED
                        </span>
                      </div>

                      <h1 className="font-ax-display m-0 text-3xl leading-none font-bold tracking-tight uppercase sm:text-4xl xl:text-[44px]">
                        {(() => {
                          const words = activeItem.name.toUpperCase().split(' ').filter(Boolean);
                          if (words.length <= 1) {
                            return (
                              <span className="bg-gradient-to-r from-white to-[#D946EF] bg-clip-text text-transparent">
                                {activeItem.name.toUpperCase()}
                              </span>
                            );
                          }
                          const head = words.slice(0, -1).join(' ');
                          const tail = words[words.length - 1];
                          return (
                            <>
                              <span className="text-white">{head} </span>
                              <span className="bg-gradient-to-r from-[#C084FC] via-[#A855F7] to-[#D946EF] bg-clip-text text-transparent">
                                {tail}
                              </span>
                            </>
                          );
                        })()}
                      </h1>

                      <p className="truncate text-xs text-slate-300/85 sm:text-sm">
                        {activeItem.nativeName ? `${activeItem.nativeName} · ` : ''}
                        {formatFavs(activeItem.favourites)} favorites on AniList
                      </p>
                    </div>
                  </div>

                  {/* Follow Button */}
                  <div className="shrink-0">
                    <button
                      type="button"
                      disabled={followPending}
                      onClick={() => void handleToggleFollow()}
                      className={cn(
                        'inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition-all cursor-pointer disabled:opacity-60',
                        isFollowed
                          ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                          : 'bg-gradient-to-r from-[#A855F7] to-[#D946EF] text-white shadow-[0_0_24px_rgba(168,85,247,0.4)] hover:from-[#C084FC] hover:to-[#E879F9]',
                      )}
                    >
                      <Heart className={cn('h-4 w-4', isFollowed && 'fill-current')} />
                      <span>
                        {isFollowed
                          ? kind === 'studios'
                            ? 'Following Studio'
                            : 'Following Creator'
                          : kind === 'studios'
                            ? 'Follow Studio'
                            : 'Follow Creator'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* 3 Stat Chips */}
                <div className="relative z-10 mt-6 grid grid-cols-1 gap-3 border-t border-purple-400/15 pt-5 sm:grid-cols-3">
                  {kind === 'creators' ? (
                    <>
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-purple-400/15 bg-[#08060F]/75 px-4 py-2.5">
                        <span className="font-mono text-[10px] tracking-wider text-slate-400 uppercase">
                          Works Listed
                        </span>
                        <span className="font-mono text-xs font-bold text-purple-200 sm:text-[13px]">
                          {activeLoaded?.totalWorks || activeWorks.length}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-purple-400/15 bg-[#08060F]/75 px-4 py-2.5">
                        <span className="font-mono text-[10px] tracking-wider text-slate-400 uppercase">
                          Primary Role
                        </span>
                        <span className="truncate font-mono text-xs font-bold text-cyan-300 sm:text-[13px]">
                          {activeItem.subtitle}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-purple-400/15 bg-[#08060F]/75 px-4 py-2.5">
                        <span className="font-mono text-[10px] tracking-wider text-slate-400 uppercase">
                          Favorites
                        </span>
                        <span className="font-mono text-xs font-bold text-fuchsia-300 sm:text-[13px]">
                          {formatFavs(activeItem.favourites)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-purple-400/15 bg-[#08060F]/75 px-4 py-2.5">
                        <span className="font-mono text-[10px] tracking-wider text-slate-400 uppercase">
                          Avg Rating
                        </span>
                        <span className="font-mono text-xs font-bold text-amber-300 sm:text-[13px]">
                          {avgScore ? `★ ${avgScore}` : 'NR'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-purple-400/15 bg-[#08060F]/75 px-4 py-2.5">
                        <span className="font-mono text-[10px] tracking-wider text-slate-400 uppercase">
                          Catalog Count
                        </span>
                        <span className="font-mono text-xs font-bold text-purple-200 sm:text-[13px]">
                          {activeLoaded?.totalWorks || activeWorks.length} works
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-purple-400/15 bg-[#08060F]/75 px-4 py-2.5">
                        <span className="font-mono text-[10px] tracking-wider text-slate-400 uppercase">
                          Peak Hit
                        </span>
                        <span className="truncate font-mono text-xs font-bold text-emerald-300 sm:text-[13px]">
                          {peakHit ?? '—'}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {/* Completed by you line below stats */}
                <div className="relative z-10 mt-4 text-sm font-semibold text-emerald-300">
                  {completedCount} of {activeWorks.length}{' '}
                  {activeLoaded?.isCompleteList === false
                    ? 'completed (loaded)'
                    : 'completed by you'}
                </div>
              </section>

              {/* Controls & Filter Strip */}
              <section className="flex flex-col justify-between gap-3 rounded-2xl border border-purple-400/15 bg-[#110D1E]/90 px-4 py-3 md:flex-row md:items-center">
                {/* Format Filter Pills */}
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                  <span className="mr-1 hidden font-mono text-[10px] font-bold tracking-wider text-slate-500 uppercase sm:inline">
                    Format:
                  </span>
                  {availableFormats.map((fmt) => {
                    const active = formatFilter === fmt;
                    return (
                      <button
                        key={fmt}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setFormatFilter(fmt);
                          setVisibleCount(WORKS_PAGE_SIZE);
                        }}
                        className={cn(
                          'shrink-0 rounded-full border px-3 py-1 font-mono text-[11px] font-bold transition-all cursor-pointer',
                          active
                            ? 'border-purple-400/55 bg-purple-500/25 text-white'
                            : 'border-transparent bg-transparent text-slate-400 hover:bg-white/5 hover:text-white',
                        )}
                      >
                        {fmt === 'All' ? 'All' : formatMediaFormat(fmt)}
                      </button>
                    );
                  })}
                </div>

                {/* Sort Pills + Grid/Compact Toggle */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div
                    role="group"
                    aria-label="Sort works"
                    className="inline-flex items-center rounded-xl border border-purple-400/20 bg-[#08060F] p-0.5"
                  >
                    {SORT_OPTIONS.map((opt) => {
                      const active = sortBy === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setSortBy(opt.key);
                            setVisibleCount(WORKS_PAGE_SIZE);
                          }}
                          className={cn(
                            'rounded-lg px-3 py-1 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer',
                            active
                              ? 'bg-gradient-to-r from-[#A855F7] to-[#D946EF] text-white shadow-sm'
                              : 'text-slate-400 hover:text-white',
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    role="group"
                    aria-label="Card layout"
                    className="inline-flex items-center rounded-xl border border-purple-400/20 bg-[#08060F] p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => setCardLayout('grid')}
                      title="Poster Grid"
                      aria-label="Poster Grid"
                      aria-pressed={cardLayout === 'grid'}
                      className={cn(
                        'flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer',
                        cardLayout === 'grid'
                          ? 'border-purple-400/40 bg-purple-600/35 text-white'
                          : 'border-transparent text-slate-400 hover:text-white',
                      )}
                    >
                      <LayoutGrid className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardLayout('compact')}
                      title="Compact List"
                      aria-label="Compact List"
                      aria-pressed={cardLayout === 'compact'}
                      className={cn(
                        'flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer',
                        cardLayout === 'compact'
                          ? 'border-purple-400/40 bg-purple-600/35 text-white'
                          : 'border-transparent text-slate-400 hover:text-white',
                      )}
                    >
                      <LayoutList className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </section>

              {/* Catalog Grid / Loading / Error */}
              {isLoadingActive ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div
                      key={i}
                      className="aspect-[2/3] animate-pulse rounded-2xl border border-purple-400/15 bg-[#151026]"
                    />
                  ))}
                </div>
              ) : activeLoaded?.error && activeWorks.length === 0 ? (
                <div className="rounded-2xl border border-purple-400/20 bg-[#110D1E] p-10 text-center space-y-3">
                  <p className="text-sm font-semibold text-white">{activeLoaded.error}</p>
                  <button
                    type="button"
                    onClick={() => void loadEntityWorks(kind, activeItem, true)}
                    className="inline-flex items-center gap-2 rounded-full border border-purple-400/40 bg-purple-500/20 px-4 py-2 text-xs font-semibold text-purple-200 transition hover:bg-purple-500/35 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Retry</span>
                  </button>
                </div>
              ) : filteredAndSortedWorks.length === 0 ? (
                <div className="rounded-2xl border border-purple-400/15 bg-[#110D1E] p-10 text-center space-y-3">
                  <p className="text-sm font-semibold text-white">
                    No {formatFilter === 'All' ? '' : `${formatMediaFormat(formatFilter)} `}entries listed
                  </p>
                  {formatFilter !== 'All' && (
                    <button
                      type="button"
                      onClick={() => setFormatFilter('All')}
                      className="rounded-full border border-purple-400/40 bg-purple-500/20 px-4 py-1.5 font-mono text-xs font-bold text-purple-200 cursor-pointer"
                    >
                      Show All Formats
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  <div
                    className={cn(
                      cardLayout === 'compact'
                        ? 'grid grid-cols-1 gap-3.5 md:grid-cols-2'
                        : 'grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4',
                    )}
                  >
                    {visibleWorks.map((w) => {
                      const entry = entries.get(w.id);
                      const inLibrary = Boolean(entry);
                      const isAdding = addingIds.has(w.id);
                      const upcoming = isUpcomingWork(w);
                      const yearOrUpcoming = upcoming ? 'Upcoming' : String(w.year);
                      const epText =
                        typeof w.episodes === 'number'
                          ? w.episodes === 1
                            ? '1 ep'
                            : `${w.episodes} eps`
                          : null;
                      const roleLine =
                        w.characterNames.length > 0
                          ? `as ${w.characterNames.join(', ')}`
                          : null;

                      if (cardLayout === 'compact') {
                        return (
                          <article
                            key={w.id}
                            className="ax-shine group flex items-center justify-between gap-3.5 rounded-2xl border border-purple-300/15 bg-gradient-to-br from-[#151026] to-[#100C1C] p-3 transition-all hover:-translate-y-0.5 hover:border-purple-400/50"
                          >
                            <button
                              type="button"
                              onClick={() => setModalWork(w)}
                              className="flex min-w-0 flex-1 items-center gap-3.5 text-left cursor-pointer"
                            >
                              <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#08060F]">
                                {w.image ? (
                                  <Image
                                    src={w.image}
                                    alt={w.title}
                                    fill
                                    unoptimized
                                    sizes="48px"
                                    className="object-cover"
                                  />
                                ) : (
                                  <span className="flex h-full w-full items-center justify-center font-ax-display text-xs text-white/50">
                                    {w.title.slice(0, 2)}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0 space-y-1">
                                <h3
                                  title={w.title}
                                  className="truncate text-sm font-bold text-white transition-colors group-hover:text-[#C084FC]"
                                >
                                  {w.title}
                                </h3>
                                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] text-slate-400">
                                  <span>{formatMediaFormat(w.format)}</span>
                                  {epText && <span>· {epText}</span>}
                                  <span className={upcoming ? 'text-cyan-300 font-semibold' : ''}>
                                    · {yearOrUpcoming}
                                  </span>
                                  {w.score ? (
                                    <span className="font-bold text-amber-400">
                                      ★ {w.score.toFixed(1)}
                                    </span>
                                  ) : null}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {entry && <LibraryStatusBadge status={entry.status} />}
                                  {roleLine && (
                                    <span
                                      title={roleLine}
                                      className="max-w-full truncate rounded border border-purple-400/30 bg-purple-500/15 px-2 py-0.5 font-mono text-[9.5px] text-purple-200"
                                    >
                                      {roleLine}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>

                            <button
                              type="button"
                              disabled={inLibrary || isAdding}
                              onClick={() => void handleAddToLibrary(w)}
                              className={cn(
                                'shrink-0 rounded-lg border px-2.5 py-1.5 font-mono text-[10px] font-bold transition cursor-pointer disabled:cursor-default',
                                inLibrary
                                  ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-300'
                                  : 'border-purple-400/25 bg-[#08060F] text-slate-300 hover:border-purple-400/60 hover:text-white',
                              )}
                            >
                              {inLibrary ? '✓ In Library' : isAdding ? 'Adding…' : '+ Library'}
                            </button>
                          </article>
                        );
                      }

                      return (
                        <article
                          key={w.id}
                          className="ax-shine group flex flex-col overflow-hidden rounded-2xl border border-purple-300/15 bg-gradient-to-b from-[#151026] to-[#100C1C] transition-all duration-200 hover:-translate-y-1 hover:border-purple-400/55 hover:shadow-[0_20px_44px_-10px_rgba(3,2,10,0.92),0_0_24px_rgba(168,85,247,0.2)]"
                        >
                          {/* 2:3 Poster Cover */}
                          <div className="relative aspect-[2/3] w-full overflow-hidden bg-slate-950">
                            <button
                              type="button"
                              onClick={() => setModalWork(w)}
                              aria-label={`View details for ${w.title}`}
                              className="relative block h-full w-full cursor-pointer text-left"
                            >
                              {w.image ? (
                                <Image
                                  src={w.image}
                                  alt={w.title}
                                  fill
                                  unoptimized
                                  sizes="(max-width: 640px) 50vw, (max-width: 1280px) 33vw, 25vw"
                                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                                />
                              ) : (
                                <span className="flex h-full w-full items-center justify-center font-ax-display text-3xl text-white/40">
                                  {w.title.slice(0, 2)}
                                </span>
                              )}
                              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#100C1C] via-[#100C1C]/60 to-transparent" />
                            </button>

                            {/* Rating or Upcoming Pill (Top-Left) */}
                            {upcoming ? (
                              <span className="pointer-events-none absolute top-2.5 left-2.5 rounded-lg border border-cyan-400/45 bg-[#08060F]/85 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300 shadow-lg backdrop-blur-md">
                                Upcoming
                              </span>
                            ) : w.score ? (
                              <span className="pointer-events-none absolute top-2.5 left-2.5 rounded-lg border border-amber-400/40 bg-[#08060F]/85 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300 shadow-lg backdrop-blur-md">
                                ★ {w.score.toFixed(1)}
                              </span>
                            ) : null}

                            {/* + Library / In Library Button (Top-Right) */}
                            <button
                              type="button"
                              disabled={inLibrary || isAdding}
                              onClick={() => void handleAddToLibrary(w)}
                              className={cn(
                                'absolute top-2.5 right-2.5 rounded-lg border px-2 py-1 font-mono text-[10px] font-bold backdrop-blur-md transition-all cursor-pointer disabled:cursor-default',
                                inLibrary
                                  ? 'border-emerald-300/70 bg-emerald-500/85 text-slate-950 opacity-100'
                                  : 'border-purple-300/35 bg-[#08060F]/85 text-white opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 hover:bg-purple-600',
                              )}
                            >
                              {inLibrary ? '✓ In Library' : isAdding ? '…' : '+ Library'}
                            </button>

                            {/* Library Status Badge (Bottom-Left) */}
                            {entry && (
                              <div className="pointer-events-none absolute bottom-2.5 left-2.5">
                                <LibraryStatusBadge status={entry.status} />
                              </div>
                            )}
                          </div>

                          {/* Card Footer */}
                          <div className="flex flex-1 flex-col justify-between space-y-1.5 p-3.5">
                            <div>
                              <h3
                                title={w.title}
                                className="line-clamp-1 text-xs leading-snug font-bold text-white transition-colors group-hover:text-[#C084FC] sm:text-[13.5px]"
                              >
                                <Link href={`/anime/${w.id}`} className="hover:underline">
                                  {w.title}
                                </Link>
                              </h3>
                              <div className="mt-1 font-mono text-[10.5px] text-slate-400">
                                {formatMediaFormat(w.format)}
                                {epText ? ` · ${epText}` : ''}
                                {` · ${yearOrUpcoming}`}
                              </div>
                            </div>

                            {roleLine && (
                              <div className="pt-1">
                                <span
                                  title={roleLine}
                                  className="block max-w-full truncate rounded-md border border-purple-400/30 bg-purple-500/15 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-purple-200"
                                >
                                  {roleLine}
                                </span>
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  {/* Load More Button */}
                  {visibleCount < filteredAndSortedWorks.length && (
                    <div className="flex justify-center pt-2">
                      <button
                        type="button"
                        onClick={() => setVisibleCount((c) => c + WORKS_PAGE_SIZE)}
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[rgba(192,132,252,0.3)] bg-[#110D1E] px-5 text-[13px] font-semibold text-white transition hover:border-purple-400/60 hover:bg-[#19132E] cursor-pointer"
                      >
                        {loadingEntityKey === activeKey && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        <span>
                          Load more ({filteredAndSortedWorks.length - visibleCount} left)
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="rounded-2xl border border-purple-400/15 bg-[#110D1E] p-10 text-center text-sm text-slate-400">
              Select a studio or creator to view their works.
            </div>
          )}
        </main>
      </div>

      {/* Detail Popup Modal */}
      {modalWork && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="entity-work-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={() => setModalWork(null)}
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
          />
          <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-purple-400/30 bg-[#151026] shadow-[0_28px_70px_rgba(0,0,0,0.92)]">
            <div className="relative flex h-48 w-full items-end overflow-hidden bg-[#0B0816] p-5">
              {modalWork.image ? (
                <Image
                  src={modalWork.image}
                  alt={modalWork.title}
                  fill
                  unoptimized
                  sizes="512px"
                  className="object-cover opacity-55"
                />
              ) : null}
              <div className="absolute inset-0 bg-gradient-to-t from-[#151026] via-[#151026]/45 to-transparent" />
              <button
                type="button"
                onClick={() => setModalWork(null)}
                aria-label="Close detail popup"
                className="absolute top-3.5 right-3.5 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md transition hover:bg-black/85 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded border border-purple-400/35 bg-purple-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-purple-200">
                    {formatMediaFormat(modalWork.format)}
                  </span>
                  {typeof modalWork.episodes === 'number' && (
                    <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] text-slate-200">
                      {modalWork.episodes === 1 ? '1 ep' : `${modalWork.episodes} eps`}
                    </span>
                  )}
                  <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] text-slate-200">
                    {isUpcomingWork(modalWork) ? 'Upcoming' : modalWork.year}
                  </span>
                </div>
                <span className="font-mono text-xs font-bold text-amber-300">
                  {modalWork.score ? `★ ${modalWork.score.toFixed(1)}` : 'NR'}
                </span>
              </div>

              <div>
                <h3
                  id="entity-work-modal-title"
                  className="text-xl leading-snug font-bold text-white"
                >
                  {modalWork.title}
                </h3>
                {modalWork.characterNames.length > 0 && (
                  <p className="mt-1.5 inline-block rounded-md border border-purple-400/30 bg-purple-500/15 px-2.5 py-1 font-mono text-xs text-purple-200">
                    Character role{modalWork.characterNames.length > 1 ? 's' : ''}:{' '}
                    {modalWork.characterNames.join(', ')}
                  </p>
                )}
              </div>

              {/* Community Score Bar */}
              {(() => {
                const scorePct = modalWork.score
                  ? Math.min(100, Math.max(0, Math.round((modalWork.score / 10) * 100)))
                  : 0;
                return (
                  <div className="space-y-1.5">
                    <div className="flex justify-between font-mono text-[10px] text-slate-400">
                      <span>Community Score</span>
                      <span>{modalWork.score ? `${scorePct}%` : 'NR'}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[#08060F]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#A855F7] via-[#D946EF] to-amber-400"
                        style={{ width: `${scorePct}%` }}
                      />
                    </div>
                  </div>
                );
              })()}

              {modalWork.genres.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {modalWork.genres.slice(0, 5).map((g) => (
                    <span
                      key={g}
                      className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-slate-300"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {(() => {
                  const existingEntry = entries.get(modalWork.id);
                  const isAdding = addingIds.has(modalWork.id);
                  if (existingEntry) {
                    return (
                      <div className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/20 px-4 py-2.5 text-sm font-bold text-emerald-300">
                        <Check className="h-4 w-4" />
                        <span>In Library</span>
                        <LibraryStatusBadge status={existingEntry.status} />
                      </div>
                    );
                  }
                  return (
                    <button
                      type="button"
                      disabled={isAdding}
                      onClick={() => void handleAddToLibrary(modalWork)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#D946EF] px-4 py-2.5 text-sm font-bold text-white shadow-[0_0_20px_rgba(168,85,247,0.4)] transition hover:from-[#C084FC] hover:to-[#E879F9] cursor-pointer disabled:opacity-60"
                    >
                      <Plus className="h-4 w-4" />
                      <span>{isAdding ? 'Adding…' : 'Add to Plan to Watch'}</span>
                    </button>
                  );
                })()}

                <Link
                  href={`/anime/${modalWork.id}`}
                  onClick={() => setModalWork(null)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/25 bg-[#0D0A18] px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-[#1B1530]"
                >
                  <span>Full Page</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
