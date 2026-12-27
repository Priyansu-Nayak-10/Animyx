'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';
import {
  Bell,
  ExternalLink,
  Heart,
  LayoutGrid,
  LayoutList,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { AddToListMenu } from '@/components/anime/AddToListMenu';
import { CardStatusBadge, SubDubBadges, hasAnimeReleasedEpisode } from '@/components/ui/CardStatusBadge';
import { useDubStatus } from '@/lib/dubs/useDubStatus';

function WorkAudioBadges({
  malId,
  rawStatus,
  status,
  compact = false,
  className,
}: {
  malId?: number | null;
  rawStatus?: string | null;
  status?: string | null;
  compact?: boolean;
  className?: string;
}) {
  const dubStatus = useDubStatus(malId);
  const hasSub = hasAnimeReleasedEpisode({ rawStatus, status });
  const hasDub = dubStatus === 'full' || dubStatus === 'partial';
  return <SubDubBadges hasSub={hasSub} hasDub={hasDub} compact={compact} className={className} />;
}
import { Paginator } from '@/components/discover/Paginator';
import {
  getEntityFollowsAction,
  getEntityWorksAction,
  toggleEntityFollowAction,
} from '@/lib/actions';
import {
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
import { getReleaseBadgeMeta, STATUS_META } from '@/components/library/libraryUtils';
import { formatStartDateString, getAnimeSynopsis, getPreferredScrollBehavior } from '@/lib/utils';
import { cn } from '@/lib/utils';

const LEADERBOARD_LIMIT = 16;
const WORKS_PAGE_SIZE = 20;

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
  isFinished: boolean;
  isCompleteList: boolean;
  totalWorks: number;
  hasMoreToLoad: boolean;
  isRefreshing: boolean;
  isStale: boolean;
  retryAfterMs?: number;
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

export function StudiosClient({
  studios,
  creators,
  embeddedKind,
  initialQuery = '',
}: {
  studios: StudioOrCreatorItem[];
  creators: StudioOrCreatorItem[];
  embeddedKind?: 'studios' | 'creators';
  initialQuery?: string;
}) {
  const { user, entries, follows, toggleFollow, openSignInPrompt } = useLibrary();
  const { showToast } = useToast();
  const searchParams = useSearchParams();

  const [localKind, setLocalKind] = useState<'studios' | 'creators'>('studios');
  const kind = embeddedKind ?? localKind;

  const urlQuery = searchParams.get('q') ?? initialQuery;
  const urlEntityRaw = Number.parseInt(searchParams.get('entity') || '', 10);
  const urlEntity = Number.isInteger(urlEntityRaw) && urlEntityRaw > 0 ? urlEntityRaw : null;
  const urlPageRaw = Number.parseInt(searchParams.get('spage') || '1', 10);
  const urlPage = Number.isInteger(urlPageRaw) && urlPageRaw >= 1 ? urlPageRaw : 1;
  const urlFormat = searchParams.get('sformat') || 'All';
  const urlSortRaw = searchParams.get('ssort');
  const urlSort: EntityWorkSort =
    urlSortRaw === 'top' || urlSortRaw === 'popular' ? urlSortRaw : 'new';
  const urlRoleRaw = searchParams.get('srole');
  const urlRole: CreatorRoleFilter =
    urlRoleRaw === 'voice' || urlRoleRaw === 'manga' || urlRoleRaw === 'director'
      ? urlRoleRaw
      : 'all';

  const [query, setQuery] = useState(urlQuery);
  const [creatorFilter, setCreatorFilter] = useState<CreatorRoleFilter>(urlRole);
  const [selectedByKind, setSelectedByKind] = useState<{
    studios: number | null;
    creators: number | null;
  }>(() => ({
    studios: kind === 'studios' && urlEntity ? urlEntity : (studios[0]?.id ?? null),
    creators: kind === 'creators' && urlEntity ? urlEntity : (creators[0]?.id ?? null),
  }));
  const selectedId = selectedByKind[kind];
  const [formatFilter, setFormatFilter] = useState<string>(urlFormat);
  const [sortBy, setSortBy] = useState<EntityWorkSort>(urlSort);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [currentPage, setCurrentPage] = useState(urlPage);
  const [modalWork, setModalWork] = useState<EntityWorkItem | null>(null);
  const workDialogRef = useRef<HTMLDivElement>(null);
  useModalFocusTrap(Boolean(modalWork), workDialogRef, () => setModalWork(null));
  const [openWorkMenuId, setOpenWorkMenuId] = useState<number | null>(null);
  const [loadedImageUrls, setLoadedImageUrls] = useState<Set<string>>(() => new Set());
  const [failedImageKeys, setFailedImageKeys] = useState<Set<string>>(() => new Set());
  const [failedWorkImageIds, setFailedWorkImageIds] = useState<Set<number>>(() => new Set());

  const prevKindRef = useRef(kind);
  useEffect(() => {
    if (prevKindRef.current === kind) return;
    prevKindRef.current = kind;
    setQuery('');
    setCreatorFilter('all');
    setFormatFilter('All');
    setCurrentPage(1);
  }, [kind]);

  // Sync Studios/Creators state to URL so Back & refresh preserve selection, filters, and page
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (query.trim()) params.set('q', query.trim());
    else params.delete('q');
    if (selectedId) params.set('entity', String(selectedId));
    else params.delete('entity');
    if (currentPage > 1) params.set('spage', String(currentPage));
    else params.delete('spage');
    if (formatFilter && formatFilter !== 'All') params.set('sformat', formatFilter);
    else params.delete('sformat');
    if (sortBy !== 'new') params.set('ssort', sortBy);
    else params.delete('ssort');
    if (kind === 'creators' && creatorFilter !== 'all') params.set('srole', creatorFilter);
    else params.delete('srole');

    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [kind, query, selectedId, currentPage, formatFilter, sortBy, creatorFilter]);

  // Per-entity full works cache (populated from SSR for #1 when cached in DB, then stepped via server action)
  const [worksCache, setWorksCache] = useState<Record<string, LoadedWorksEntry>>(() => {
    const initial: Record<string, LoadedWorksEntry> = {};
    for (const s of studios) {
      if (s.isFinished !== undefined || s.works.length > 0) {
        initial[getEntityCacheKey('studios', s.id)] = {
          works: s.works,
          isFinished: Boolean(s.isFinished),
          isCompleteList: Boolean(s.isCompleteList),
          totalWorks: s.totalWorks ?? s.works.length,
          hasMoreToLoad: s.hasMoreToLoad ?? !s.isFinished,
          isRefreshing: Boolean(s.isStale),
          isStale: Boolean(s.isStale),
        };
      }
    }
    for (const c of creators) {
      if (c.isFinished !== undefined || c.works.length > 0) {
        initial[getEntityCacheKey('creators', c.id)] = {
          works: c.works,
          isFinished: Boolean(c.isFinished),
          isCompleteList: Boolean(c.isCompleteList),
          totalWorks: c.totalWorks ?? c.works.length,
          hasMoreToLoad: c.hasMoreToLoad ?? !c.isFinished,
          isRefreshing: Boolean(c.isStale),
          isStale: Boolean(c.isStale),
        };
      }
    }
    return initial;
  });
  const inFlightKeysRef = useRef<Set<string>>(new Set());
  const stepTimerRef = useRef<number | null>(null);
  const noProgressCountRef = useRef<Record<string, number>>({});
  const [loadingEntityKey, setLoadingEntityKey] = useState<string | null>(null);
  const [followedKeys, setFollowedKeys] = useState<Set<string>>(new Set());
  const [followPending, setFollowPending] = useState(false);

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
  const activeLoaded: LoadedWorksEntry | undefined = useMemo(() => {
    if (!activeKey || !activeItem) return undefined;
    if (worksCache[activeKey]) return worksCache[activeKey];
    if (activeItem.isFinished !== undefined || activeItem.works.length > 0) {
      return {
        works: activeItem.works,
        isFinished: Boolean(activeItem.isFinished),
        isCompleteList: Boolean(activeItem.isCompleteList),
        totalWorks: activeItem.totalWorks ?? activeItem.works.length,
        hasMoreToLoad: activeItem.hasMoreToLoad ?? !activeItem.isFinished,
        isRefreshing: Boolean(activeItem.isStale),
        isStale: Boolean(activeItem.isStale),
      };
    }
    return undefined;
  }, [activeKey, activeItem, worksCache]);

  const loadEntityWorksStep = useCallback(
    async (targetKind: 'studios' | 'creators', item: StudioOrCreatorItem, clearError = false) => {
      const key = getEntityCacheKey(targetKind, item.id);
      if (inFlightKeysRef.current.has(key)) {
        return;
      }

      if (clearError) {
        noProgressCountRef.current[key] = 0;
        setWorksCache((prev) =>
          prev[key]
            ? {
                ...prev,
                [key]: { ...prev[key], error: undefined, isRefreshing: true },
              }
            : prev,
        );
      }

      inFlightKeysRef.current.add(key);
      setLoadingEntityKey(key);
      try {
        const res = await getEntityWorksAction({
          kind: targetKind,
          id: item.id,
          occupations: item.occupations,
        });
        setWorksCache((prev) => {
          const prevEntry = prev[key];
          const nextWorks = res.works.length > 0 ? res.works : prevEntry?.works ?? [];
          const prevLen = prevEntry?.works.length ?? 0;
          const noProgress =
            !res.isFinished &&
            res.hasMoreToLoad &&
            !res.error &&
            nextWorks.length === prevLen;
          const stallCount = noProgress
            ? (noProgressCountRef.current[key] ?? 0) + 1
            : 0;
          noProgressCountRef.current[key] = stallCount;

          const stalledError =
            stallCount >= 8
              ? 'Loading remaining works took too long. Please retry.'
              : res.error;

          return {
            ...prev,
            [key]: {
              works: nextWorks,
              isFinished: res.isFinished,
              isCompleteList: res.isCompleteList,
              totalWorks: res.totalWorks || prevEntry?.totalWorks || 0,
              hasMoreToLoad: stalledError ? false : res.hasMoreToLoad,
              isRefreshing: stalledError ? false : res.isRefreshing,
              isStale: res.isStale,
              retryAfterMs: res.retryAfterMs,
              error: stalledError,
            },
          };
        });
      } catch {
        setWorksCache((prev) => ({
          ...prev,
          [key]: {
            works: prev[key]?.works ?? item.works ?? [],
            isFinished: Boolean(prev[key]?.isFinished),
            isCompleteList: Boolean(prev[key]?.isCompleteList),
            totalWorks: prev[key]?.totalWorks ?? item.totalWorks ?? 0,
            hasMoreToLoad: false,
            isRefreshing: false,
            isStale: Boolean(prev[key]?.isStale),
            error: "Can't reach AniList right now. Please try again.",
          },
        }));
      } finally {
        inFlightKeysRef.current.delete(key);
        setLoadingEntityKey((curr) => (curr === key ? null : curr));
      }
    },
    [],
  );

  // Drive resumable page-by-page loading for the active studio/creator
  useEffect(() => {
    if (stepTimerRef.current !== null) {
      window.clearTimeout(stepTimerRef.current);
      stepTimerRef.current = null;
    }
    if (!activeItem || !activeKey) return;
    if (activeLoaded?.error) return;
    const needsLoad = !activeLoaded || activeLoaded.hasMoreToLoad;
    if (!needsLoad || inFlightKeysRef.current.has(activeKey)) return;

    const delayMs = activeLoaded?.retryAfterMs ?? (activeLoaded ? 150 : 0);
    let cancelled = false;
    stepTimerRef.current = window.setTimeout(() => {
      if (!cancelled) {
        void loadEntityWorksStep(kind, activeItem);
      }
    }, delayMs);

    return () => {
      cancelled = true;
      if (stepTimerRef.current !== null) {
        window.clearTimeout(stepTimerRef.current);
        stepTimerRef.current = null;
      }
    };
  }, [activeItem, activeKey, activeLoaded, kind, loadEntityWorksStep]);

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

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedWorks.length / WORKS_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const visibleWorks = useMemo(() => {
    const start = (safePage - 1) * WORKS_PAGE_SIZE;
    return filteredAndSortedWorks.slice(start, start + WORKS_PAGE_SIZE);
  }, [filteredAndSortedWorks, safePage]);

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
  const isFinished = Boolean(activeLoaded?.isFinished);
  const isInitialIncomplete = !isFinished && !activeLoaded?.error;
  const isPartialCap = isFinished && activeLoaded?.isCompleteList === false;
  const isLoadingActive = Boolean(activeKey && loadingEntityKey === activeKey && activeWorks.length === 0);

  const handleSelectEntity = (id: number) => {
    setSelectedByKind((prev) => ({ ...prev, [kind]: id }));
    setFormatFilter('All');
    setCurrentPage(1);
  };

  const handleSwitchKind = (next: 'studios' | 'creators') => {
    setLocalKind(next);
    setQuery('');
    setCreatorFilter('all');
    setFormatFilter('All');
    setCurrentPage(1);
    const nextPool = next === 'studios' ? studios : creators;
    setSelectedByKind((prev) => ({
      ...prev,
      [next]: prev[next] ?? nextPool[0]?.id ?? null,
    }));
  };

  const handleCreatorFilterChange = (next: CreatorRoleFilter) => {
    setCreatorFilter(next);
    setFormatFilter('All');
    setCurrentPage(1);
    const nextFiltered = pool.filter((item) => matchesCreatorFilter(item.occupations, next));
    setSelectedByKind((prev) => ({
      ...prev,
      [kind]: nextFiltered[0]?.id ?? null,
    }));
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
            onChange={(e) => {
              setQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder={kind === 'studios' ? 'Search studios...' : 'Search creators...'}
            aria-label={kind === 'studios' ? 'Search studios' : 'Search creators'}
            className="w-full bg-transparent pr-2 text-sm text-white placeholder-slate-400 focus:outline-none"
          />
          {query.trim().length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCurrentPage(1);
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
                      {activeItem.image &&
                      !failedImageKeys.has(`${activeItem.id}:${activeItem.image}`) ? (
                        <>
                          {!loadedImageUrls.has(activeItem.image) && (
                            <span
                              aria-hidden="true"
                              className="font-ax-display animate-pulse bg-gradient-to-br from-white to-[#F0ABFC] bg-clip-text text-2xl font-bold tracking-wider text-transparent sm:text-3xl"
                            >
                              {getMonogram(activeItem.name)}
                            </span>
                          )}
                          <Image
                            key={`${activeItem.id}:${activeItem.image}`}
                            src={activeItem.image}
                            alt={activeItem.name}
                            fill
                            unoptimized
                            sizes="80px"
                            onLoad={() => {
                              const url = activeItem.image;
                              if (!url) return;
                              setLoadedImageUrls((prev) => {
                                if (prev.has(url)) return prev;
                                const next = new Set(prev);
                                next.add(url);
                                return next;
                              });
                            }}
                            onError={() => {
                              const errKey = `${activeItem.id}:${activeItem.image}`;
                              setFailedImageKeys((prev) => {
                                if (prev.has(errKey)) return prev;
                                const next = new Set(prev);
                                next.add(errKey);
                                return next;
                              });
                            }}
                            className={cn(
                              'object-cover transition-opacity duration-200',
                              loadedImageUrls.has(activeItem.image) ? 'opacity-100' : 'opacity-0',
                            )}
                          />
                        </>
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
                          {isPartialCap ? 'Works Listed (loaded)' : 'Works Listed'}
                        </span>
                        <span className="font-mono text-xs font-bold text-purple-200 sm:text-[13px]">
                          {isInitialIncomplete
                            ? 'Loading…'
                            : activeLoaded?.totalWorks || activeWorks.length}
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
                          {isPartialCap || isInitialIncomplete ? 'Avg Rating (loaded)' : 'Avg Rating'}
                        </span>
                        <span className="font-mono text-xs font-bold text-amber-300 sm:text-[13px]">
                          {isInitialIncomplete && activeWorks.length === 0
                            ? 'Loading…'
                            : avgScore
                              ? `★ ${avgScore}`
                              : 'NR'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-purple-400/15 bg-[#08060F]/75 px-4 py-2.5">
                        <span className="font-mono text-[10px] tracking-wider text-slate-400 uppercase">
                          {isPartialCap || isInitialIncomplete ? 'Catalog (loaded)' : 'Catalog Count'}
                        </span>
                        <span className="font-mono text-xs font-bold text-purple-200 sm:text-[13px]">
                          {isInitialIncomplete && activeWorks.length === 0
                            ? 'Loading…'
                            : isInitialIncomplete
                              ? `${activeWorks.length}+ works`
                              : `${activeLoaded?.totalWorks || activeWorks.length} works`}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-purple-400/15 bg-[#08060F]/75 px-4 py-2.5">
                        <span className="font-mono text-[10px] tracking-wider text-slate-400 uppercase">
                          {isPartialCap || isInitialIncomplete ? 'Peak Hit (loaded)' : 'Peak Hit'}
                        </span>
                        <span className="truncate font-mono text-xs font-bold text-emerald-300 sm:text-[13px]">
                          {isInitialIncomplete && activeWorks.length === 0
                            ? 'Loading…'
                            : peakHit ?? '—'}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {/* Completed by you line below stats */}
                <div className="relative z-10 mt-4 text-sm font-semibold text-emerald-300">
                  {isInitialIncomplete && activeWorks.length === 0
                    ? 'Loading full stats…'
                    : `${completedCount} of ${activeWorks.length}${isInitialIncomplete ? '+' : ''} ${
                        isPartialCap || isInitialIncomplete ? 'completed (loaded works)' : 'completed by you'
                      }`}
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
                          setCurrentPage(1);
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

                {/* Sort Pills + Grid/List Toggle */}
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
                            setCurrentPage(1);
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
                    aria-label="View mode"
                    className="inline-flex items-center rounded-xl border border-purple-400/20 bg-[#08060F] p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      title="Grid view"
                      aria-label="Grid view"
                      aria-pressed={viewMode === 'grid'}
                      className={cn(
                        'flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer',
                        viewMode === 'grid'
                          ? 'border-purple-400/40 bg-purple-600/35 text-white'
                          : 'border-transparent text-slate-400 hover:text-white',
                      )}
                    >
                      <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      title="List view"
                      aria-label="List view"
                      aria-pressed={viewMode === 'list'}
                      className={cn(
                        'flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer',
                        viewMode === 'list'
                          ? 'border-purple-400/40 bg-purple-600/35 text-white'
                          : 'border-transparent text-slate-400 hover:text-white',
                      )}
                    >
                      <LayoutList className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </section>

              {/* Incomplete-list or error status banner */}
              {activeLoaded?.error ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/30 bg-[#1B1020] px-4 py-2.5 text-xs text-rose-200">
                  <span>
                    {activeLoaded.error}
                    {activeWorks.length > 0
                      ? ` Showing ${activeWorks.length} loaded works.`
                      : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => void loadEntityWorksStep(kind, activeItem, true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/40 bg-purple-500/20 px-3.5 py-1 text-xs font-semibold text-purple-100 transition hover:bg-purple-500/35 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Retry</span>
                  </button>
                </div>
              ) : isInitialIncomplete && activeWorks.length > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-purple-400/20 bg-[#110D1E]/90 px-4 py-2 text-xs text-purple-200">
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#C084FC]" />
                    <span>
                      Loading remaining works
                      {activeLoaded?.totalWorks && activeLoaded.totalWorks > activeWorks.length
                        ? ` (${activeWorks.length} of ${activeLoaded.totalWorks})`
                        : ''}
                      … Sort, filter, and search currently cover the {activeWorks.length} loaded works.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadEntityWorksStep(kind, activeItem, true)}
                    className="inline-flex items-center gap-1 rounded-full border border-purple-400/35 bg-purple-500/15 px-3 py-0.5 text-[11px] font-semibold text-purple-100 transition hover:bg-purple-500/30 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Retry</span>
                  </button>
                </div>
              ) : activeLoaded?.isRefreshing && activeLoaded.isStale ? (
                <div className="flex items-center gap-2 rounded-2xl border border-purple-400/20 bg-[#110D1E]/90 px-4 py-2 text-xs text-slate-300">
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#C084FC]" />
                  <span>Refreshing catalog in the background…</span>
                </div>
              ) : null}

              {/* Catalog Grid / List / Loading / Error */}
              {isLoadingActive ? (
                viewMode === 'grid' ? (
                  <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                    {Array.from({ length: 10 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-[270px] animate-pulse rounded-2xl border border-purple-400/15 bg-[#151026]"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-[88px] animate-pulse rounded-2xl border border-purple-400/15 bg-[#151026]"
                      />
                    ))}
                  </div>
                )
              ) : activeLoaded?.error && activeWorks.length === 0 ? (
                <div className="rounded-2xl border border-purple-400/20 bg-[#110D1E] p-10 text-center space-y-3">
                  <p className="text-sm font-semibold text-white">{activeLoaded.error}</p>
                  <button
                    type="button"
                    onClick={() => void loadEntityWorksStep(kind, activeItem, true)}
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
                      viewMode === 'grid'
                        ? 'grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5'
                        : 'grid grid-cols-1 gap-3.5 md:grid-cols-2',
                    )}
                  >
                    {visibleWorks.map((w) => {
                      const entry = entries.get(w.id);
                      const statusMeta = entry ? STATUS_META[entry.status] : null;
                      const upcoming = isUpcomingWork(w);
                      const isFollowing = follows.has(w.id);
                      const isMenuOpen = openWorkMenuId === w.id;
                      const releaseBadge = getReleaseBadgeMeta(w.status, w.rawStatus);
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
                      const workSnapshot = {
                        title: w.title,
                        image_url: w.image || null,
                        format: w.format,
                        episodes_total: w.episodes,
                        duration_minutes: w.duration,
                        score: w.score,
                        genres: w.genres,
                        studios:
                          w.studios.length > 0
                            ? w.studios
                            : kind === 'studios' && activeItem?.name
                              ? [activeItem.name]
                              : [],
                        airing_status: w.status,
                        synopsis: w.synopsis || null,
                        year: w.year,
                      };

                      if (viewMode === 'grid') {
                        const hoverMetaParts = [
                          formatMediaFormat(w.format),
                          w.year ? String(w.year) : null,
                          w.score ? `★ ${w.score.toFixed(1)}` : null,
                        ].filter(Boolean);
                        const hoverMeta = hoverMetaParts.join(' · ');
                        const hoverGenres = (w.genres ?? []).slice(0, 2);
                        const hoverSynopsis = getAnimeSynopsis(w);
                        const hasTopRight = (!entry && upcoming) || Boolean(statusMeta);
                        return (
                          <article
                            key={w.id}
                            className="group flex flex-col overflow-hidden rounded-2xl border border-purple-300/15 bg-[#120E20] transition-all duration-200 hover:-translate-y-0.5 hover:border-purple-400/50 hover:shadow-[0_14px_30px_-10px_rgba(3,2,10,0.9)] motion-reduce:transition-none motion-reduce:transform-none"
                          >
                            {/* Small Poster Area */}
                            <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#08060F]">
                              <button
                                type="button"
                                onClick={() => setModalWork(w)}
                                aria-label={`View details for ${w.title}`}
                                className="relative block h-full w-full cursor-pointer text-left"
                              >
                                {w.image && !failedWorkImageIds.has(w.id) ? (
                                  <Image
                                    src={w.image}
                                    alt={w.title}
                                    fill
                                    unoptimized
                                    sizes="(max-width: 640px) 45vw, (max-width: 1024px) 22vw, 180px"
                                    onError={() =>
                                      setFailedWorkImageIds((prev) => {
                                        if (prev.has(w.id)) return prev;
                                        const next = new Set(prev);
                                        next.add(w.id);
                                        return next;
                                      })
                                    }
                                    className="object-cover"
                                  />
                                ) : (
                                  <span className="flex h-full w-full items-center justify-center font-ax-display text-2xl text-white/45">
                                    {w.title.slice(0, 2)}
                                  </span>
                                )}
                                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#120E20] via-[#120E20]/45 to-transparent" />
                              </button>

                              {/* Top-Left Rating + Upcoming below it */}
                              {(w.score || releaseBadge?.label === 'Upcoming') && (
                                <div
                                  className={cn(
                                    'pointer-events-none absolute top-2 left-2 flex flex-col items-start gap-1 transition-opacity duration-200 [@media(hover:hover)]:group-hover:opacity-0 group-has-[:focus-visible]:opacity-0',
                                    isMenuOpen && 'opacity-0',
                                  )}
                                >
                                  {w.score ? (
                                    <span className="rounded-full border border-amber-400/35 bg-[#08060F]/85 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300 backdrop-blur-md">
                                      ★ {w.score.toFixed(1)}
                                    </span>
                                  ) : null}
                                  {releaseBadge?.label === 'Upcoming' && (
                                    <span
                                      className="rounded-full px-2 py-0.5 text-[9.5px] font-semibold tracking-[0.04em] backdrop-blur-md"
                                      style={{
                                        color: releaseBadge.color,
                                        backgroundColor: releaseBadge.bg,
                                        border: `1px solid ${releaseBadge.border}`,
                                      }}
                                    >
                                      Upcoming
                                    </span>
                                  )}
                                </div>
                              )}

                              {/* Top-Right: Follow bell for unadded Upcoming, or non-clickable status label (hides on hover/focus) */}
                              {!entry && upcoming ? (
                                <button
                                  type="button"
                                  aria-label={isFollowing ? `Unfollow ${w.title}` : `Follow ${w.title}`}
                                  aria-pressed={isFollowing}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    void toggleFollow(w.id, {
                                      ...workSnapshot,
                                      airing_status: w.status ?? 'Not yet aired',
                                      start_date: formatStartDateString(w.startDate),
                                    });
                                  }}
                                  className={cn(
                                    'absolute top-2 right-2 z-20 inline-flex min-h-7 items-center gap-1 rounded-full border px-2 text-[10px] font-semibold backdrop-blur-md cursor-pointer',
                                    isFollowing
                                      ? 'border-accent bg-accent-tint text-accent'
                                      : 'border-white/15 bg-[#08060F]/85 text-white hover:border-purple-400',
                                  )}
                                >
                                  <Bell className={cn('h-3 w-3', isFollowing && 'fill-current')} aria-hidden="true" />
                                  <span>{isFollowing ? 'Following' : 'Follow'}</span>
                                </button>
                              ) : entry ? (
                                <CardStatusBadge
                                  status={entry.status}
                                  className={cn(
                                    'pointer-events-none absolute top-2 right-2 z-20 transition-opacity duration-200 [@media(hover:hover)]:group-hover:opacity-0 group-has-[:focus-visible]:opacity-0',
                                    isMenuOpen && 'opacity-0',
                                  )}
                                />
                              ) : null}

                              {/* Bottom-Left Format Pill + SUB/DUB */}
                              <div className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap items-center gap-1">
                                <span className="rounded-md border border-white/15 bg-[#08060F]/85 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-slate-200 backdrop-blur-md">
                                  {formatMediaFormat(w.format)}
                                </span>
                                <WorkAudioBadges malId={w.malId} rawStatus={w.rawStatus} status={w.status} compact />
                              </div>

                              {/* Bottom-Right Airing Badge */}
                              {releaseBadge?.label === 'Airing' && (
                                <span
                                  className="pointer-events-none absolute right-2 bottom-2 rounded-full px-2 py-0.5 text-[9.5px] font-semibold tracking-[0.04em] backdrop-blur-md"
                                  style={{
                                    color: releaseBadge.color,
                                    backgroundColor: releaseBadge.bg,
                                    border: `1px solid ${releaseBadge.border}`,
                                  }}
                                >
                                  Airing
                                </span>
                              )}

                              {/* Desktop Hover / Focus Synopsis + Action Overlay */}
                              <div
                                className={cn(
                                  'pointer-events-none absolute inset-0 z-10 flex flex-col justify-between bg-[#0a0a0f]/90 p-3 backdrop-blur-[3px] transition-opacity duration-200 motion-reduce:transition-none',
                                  isMenuOpen
                                    ? 'opacity-100'
                                    : 'opacity-0 [@media(hover:hover)]:group-hover:opacity-100 group-has-[:focus-visible]:opacity-100',
                                )}
                              >
                                <button
                                  type="button"
                                  tabIndex={-1}
                                  aria-hidden="true"
                                  onClick={() => setModalWork(w)}
                                  className={cn(
                                    'block flex-1 space-y-1.5 overflow-hidden text-left focus-visible:outline-none cursor-pointer',
                                    isMenuOpen
                                      ? 'pointer-events-auto'
                                      : 'pointer-events-none [@media(hover:hover)]:group-hover:pointer-events-auto group-has-[:focus-visible]:pointer-events-auto',
                                  )}
                                >
                                  <p
                                    className={cn(
                                      'font-semibold leading-snug text-[#f5f3ff] line-clamp-2 text-xs',
                                      hasTopRight && 'pr-20',
                                    )}
                                  >
                                    {w.title}
                                  </p>
                                  {hoverMeta && (
                                    <p className="truncate text-[11px] font-medium text-[#c4b5fd] tabular-nums">
                                      {hoverMeta}
                                    </p>
                                  )}
                                  {hoverGenres.length > 0 && (
                                    <div className="flex flex-wrap gap-1 pt-0.5">
                                      {hoverGenres.map((genre) => (
                                        <span
                                          key={genre}
                                          className="rounded-md border border-white/10 bg-[#191927]/90 px-1.5 py-0.5 text-[10px] font-medium text-[#f5f3ff]/90"
                                        >
                                          {genre}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                  <p className="line-clamp-4 pt-0.5 text-[11px] leading-relaxed text-[#9a9ab0]">
                                    {hoverSynopsis}
                                  </p>
                                </button>

                                {(!upcoming || entry) && (
                                  <div
                                    className={cn(
                                      'pt-2',
                                      isMenuOpen
                                        ? 'pointer-events-auto'
                                        : 'pointer-events-none [@media(hover:hover)]:group-hover:pointer-events-auto group-has-[:focus-visible]:pointer-events-auto',
                                    )}
                                  >
                                    <AddToListMenu
                                      anilistId={w.id}
                                      airingStatus={w.status}
                                      snapshot={workSnapshot}
                                      variant="card"
                                      onOpenChange={(open) => setOpenWorkMenuId(open ? w.id : null)}
                                    />
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Compact Card Body */}
                            <div className="flex flex-1 flex-col justify-between gap-1.5 p-2.5">
                              <button
                                type="button"
                                onClick={() => setModalWork(w)}
                                className="flex flex-1 flex-col justify-between gap-1.5 text-left cursor-pointer"
                              >
                                <h3
                                  title={w.title}
                                  className="line-clamp-2 text-xs leading-snug font-bold text-white transition-colors group-hover:text-[#C084FC]"
                                >
                                  {w.title}
                                </h3>

                                <div className="space-y-1">
                                  {roleLine && (
                                    <span
                                      title={roleLine}
                                      className="block max-w-full truncate rounded-full border border-purple-400/30 bg-purple-500/15 px-2 py-0.5 font-mono text-[9.5px] text-purple-200"
                                    >
                                      {roleLine}
                                    </span>
                                  )}
                                  <div className="font-mono text-[10px] text-slate-400">
                                    {epText ? `${epText} · ${yearOrUpcoming}` : yearOrUpcoming}
                                  </div>
                                </div>
                              </button>

                              {(!upcoming || entry) && (
                                <div className="hidden justify-end pt-0.5 [@media(hover:none)]:flex">
                                  <AddToListMenu
                                    anilistId={w.id}
                                    airingStatus={w.status}
                                    snapshot={workSnapshot}
                                    variant="compact"
                                  />
                                </div>
                              )}
                            </div>
                          </article>
                        );
                      }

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
                              {w.image && !failedWorkImageIds.has(w.id) ? (
                                <Image
                                  src={w.image}
                                  alt={w.title}
                                  fill
                                  unoptimized
                                  sizes="48px"
                                  onError={() =>
                                    setFailedWorkImageIds((prev) => {
                                      if (prev.has(w.id)) return prev;
                                      const next = new Set(prev);
                                      next.add(w.id);
                                      return next;
                                    })
                                  }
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
                                {releaseBadge && (
                                  <span
                                    className="rounded-full px-2 py-0.5 text-[9.5px] font-semibold tracking-[0.04em]"
                                    style={{
                                      color: releaseBadge.color,
                                      backgroundColor: releaseBadge.bg,
                                      border: `1px solid ${releaseBadge.border}`,
                                    }}
                                  >
                                    {releaseBadge.label}
                                  </span>
                                )}
                                {roleLine && (
                                  <span
                                    title={roleLine}
                                    className="max-w-full truncate rounded border border-purple-400/30 bg-purple-500/15 px-2 py-0.5 font-mono text-[9.5px] text-purple-200"
                                  >
                                    {roleLine}
                                  </span>
                                )}
                                <WorkAudioBadges malId={w.malId} rawStatus={w.rawStatus} status={w.status} compact />
                              </div>
                            </div>
                          </button>

                          {!entry && upcoming ? (
                            <button
                              type="button"
                              aria-label={isFollowing ? `Unfollow ${w.title}` : `Follow ${w.title}`}
                              aria-pressed={isFollowing}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                void toggleFollow(w.id, {
                                  ...workSnapshot,
                                  airing_status: w.status ?? 'Not yet aired',
                                  start_date: formatStartDateString(w.startDate),
                                });
                              }}
                              className={cn(
                                'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold cursor-pointer',
                                isFollowing
                                  ? 'border-accent bg-accent-tint text-accent'
                                  : 'border-white/15 bg-[#08060F] text-white hover:border-purple-400',
                              )}
                            >
                              <Bell className={cn('h-3 w-3', isFollowing && 'fill-current')} aria-hidden="true" />
                              <span>{isFollowing ? 'Following' : 'Follow'}</span>
                            </button>
                          ) : (
                            <div className="shrink-0">
                              {/* Desktop: badge by default, replaced by interactive menu on hover/focus */}
                              {entry && (
                                <CardStatusBadge
                                  status={entry.status}
                                  className={cn(
                                    'hidden [@media(hover:hover)]:inline-flex [@media(hover:hover)]:group-hover:hidden group-has-[:focus-visible]:hidden',
                                    isMenuOpen && '[@media(hover:hover)]:hidden',
                                  )}
                                />
                              )}
                              <div
                                className={cn(
                                  '[@media(hover:hover)]:hidden [@media(hover:hover)]:group-hover:block group-has-[:focus-visible]:block',
                                  isMenuOpen && '[@media(hover:hover)]:block',
                                )}
                              >
                                <AddToListMenu
                                  anilistId={w.id}
                                  airingStatus={w.status}
                                  snapshot={workSnapshot}
                                  variant="badge"
                                  onOpenChange={(open) => setOpenWorkMenuId(open ? w.id : null)}
                                />
                              </div>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>

                  <Paginator
                    mode="exact"
                    currentPage={safePage}
                    totalPages={totalPages}
                    hasNextPage={safePage < totalPages || isInitialIncomplete}
                    onPageChange={(nextPage) => {
                      setCurrentPage(Math.max(1, nextPage));
                      window.scrollTo({ top: 0, behavior: getPreferredScrollBehavior() });
                    }}
                  />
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
          <div
            ref={workDialogRef}
            className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-purple-400/30 bg-[#151026] shadow-[0_28px_70px_rgba(0,0,0,0.92)]"
          >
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
                  <WorkAudioBadges
                    malId={modalWork.malId}
                    rawStatus={modalWork.rawStatus}
                    status={modalWork.status}
                    compact
                  />
                  {entries.get(modalWork.id) && (
                    <CardStatusBadge status={entries.get(modalWork.id)!.status} />
                  )}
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
                <div className="flex-1">
                  {isUpcomingWork(modalWork) && !entries.get(modalWork.id) ? (
                    <button
                      type="button"
                      onClick={() =>
                        void toggleFollow(modalWork.id, {
                          title: modalWork.title,
                          image_url: modalWork.image || null,
                          format: modalWork.format,
                          episodes_total: modalWork.episodes,
                          duration_minutes: modalWork.duration,
                          score: modalWork.score,
                          genres: modalWork.genres,
                          airing_status: modalWork.status ?? 'Not yet aired',
                          year: modalWork.year,
                          start_date: formatStartDateString(modalWork.startDate),
                        })
                      }
                      className={cn(
                        'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors cursor-pointer',
                        follows.has(modalWork.id)
                          ? 'border border-[#a855f7] bg-[rgba(124,58,237,0.22)] text-[#e9d5ff]'
                          : 'accent-gradient text-white shadow-lg shadow-accent-from/25 hover:opacity-95',
                      )}
                    >
                      <Bell
                        className={cn('h-4 w-4', follows.has(modalWork.id) && 'fill-current')}
                        aria-hidden="true"
                      />
                      <span>{follows.has(modalWork.id) ? 'Following' : 'Follow'}</span>
                    </button>
                  ) : (
                    <AddToListMenu
                      anilistId={modalWork.id}
                      airingStatus={modalWork.status}
                      snapshot={{
                        title: modalWork.title,
                        image_url: modalWork.image || null,
                        format: modalWork.format,
                        episodes_total: modalWork.episodes,
                        duration_minutes: modalWork.duration,
                        score: modalWork.score,
                        genres: modalWork.genres,
                        airing_status: modalWork.status,
                        year: modalWork.year,
                      }}
                      variant="primary"
                      triggerClassName="w-full"
                    />
                  )}
                </div>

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
