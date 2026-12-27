'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bookmark, Layers, Loader2, RotateCcw, RotateCw, X } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import { getBatchedAnimeCardsAction } from '@/lib/actions/library';
import {
  buildMissingSeriesBatchAction,
  getCompletedSeriesGroupsAction,
  getUserStackStateAction,
  refreshUserCompletedSeriesAction,
  setSeriesOverrideAction,
  setStackSeasonsPreferenceAction,
} from '@/lib/actions/series';
import { groupCompletedEntries } from '@/lib/series/grouping';
import type { ClientSeriesInfo, SeriesMemberRecord } from '@/lib/series/types';
import { doneTopLoader, startTopLoader } from '@/lib/topLoader';
import { useLibrary, type LibraryEntry } from '@/components/providers/LibraryProvider';
import { LIBRARY_STATUSES, type LibraryStatus } from '@/components/ui/StatusBadge';
import { Dropdown } from '@/components/ui/Dropdown';
import { AnimeRowSkeleton } from '@/components/ui/Skeletons';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { useToast } from '@/components/ui/Toast';
import { Button, IconButton } from '@/components/ui/primitives';
import { LibraryEditModal } from '@/components/tracking/LibraryEditModal';
import { DubWatchGrid } from '@/components/library/DubWatchGrid';
import { FollowingGrid } from '@/components/library/FollowingGrid';
import { LibraryHero } from '@/components/library/LibraryHero';
import { StatusTabs, type StatusTabItem } from '@/components/library/StatusTabs';
import { LibraryToolbar } from '@/components/library/LibraryToolbar';
import { LibraryGrid } from '@/components/library/LibraryGrid';
import { LibraryList } from '@/components/library/LibraryList';
import { LibraryEmptyState } from '@/components/library/LibraryEmptyState';
import { StackDetailModal } from '@/components/library/StackDetailModal';
import { Paginator } from '@/components/discover/Paginator';
import { cn } from '@/lib/utils';
import {
  isValidSortKey,
  LIBRARY_PAGE_SIZE,
  matchesLibraryType,
  paginateLibraryItems,
  type LibraryTab,
  type LibraryTypeFilter,
  type SortKey,
} from '@/components/library/libraryUtils';

const SERIES_CACHE_PREFIX = 'animyx:series-cache:v1:';
const REFRESH_BATCH_SIZE = 15;
const REFRESH_BATCH_DELAY_MS = 350;

interface SeriesBrowserCache {
  updatedAt: number;
  series: ClientSeriesInfo[];
  stackSeasons: boolean | null;
  excludedIds: number[];
}

function seriesListToMap(items: ClientSeriesInfo[]): Map<number, ClientSeriesInfo> {
  const next = new Map<number, ClientSeriesInfo>();
  for (const s of items) {
    for (const m of s.members) {
      next.set(m.anilist_id, s);
    }
  }
  return next;
}

function mapToUniqueSeriesList(map: Map<number, ClientSeriesInfo>): ClientSeriesInfo[] {
  const byRoot = new Map<number, ClientSeriesInfo>();
  for (const s of map.values()) {
    byRoot.set(s.rootAnilistId, s);
  }
  return Array.from(byRoot.values());
}

function readSeriesBrowserCache(userId: string): SeriesBrowserCache | null {
  try {
    const raw = window.localStorage.getItem(`${SERIES_CACHE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SeriesBrowserCache>;
    if (!parsed || !Array.isArray(parsed.series)) return null;
    return {
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
      series: parsed.series,
      stackSeasons: typeof parsed.stackSeasons === 'boolean' ? parsed.stackSeasons : null,
      excludedIds: Array.isArray(parsed.excludedIds)
        ? parsed.excludedIds.filter((id): id is number => Number.isInteger(id) && id > 0)
        : [],
    };
  } catch {
    return null;
  }
}

function writeSeriesBrowserCache(userId: string, payload: SeriesBrowserCache): void {
  try {
    window.localStorage.setItem(`${SERIES_CACHE_PREFIX}${userId}`, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or access errors
  }
}

const EMPTY_MESSAGES: Record<Exclude<LibraryTab, 'dub_watch' | 'following'>, { title: string; message: string }> = {
  watching: {
    title: 'Nothing in Watching yet',
    message: 'Find something airing or finished in Explore to start tracking.',
  },
  plan_to_watch: {
    title: 'Nothing in Plan to Watch yet',
    message: 'Save upcoming or future picks from Explore and Calendar.',
  },
  completed: {
    title: 'Nothing in Completed yet',
    message: 'Mark finished anime as Completed to build your history and insights.',
  },
};

const STATUS_DOT: Record<Exclude<LibraryTab, 'dub_watch' | 'following'>, string> = {
  watching: '#c4b5fd',
  plan_to_watch: '#fbbf24',
  completed: '#4ade80',
};

function LibraryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    user,
    authLoading,
    entries,
    follows,
    dubWatches,
    dataLoading,
    dataError,
    retryLoadUserData,
    updateLibraryEntry,
    removeLibraryEntry,
    toggleFollow,
    removeDubWatch,
  } = useLibrary();

  const rawTab = searchParams.get('tab') ?? searchParams.get('status');
  const activeTab: LibraryTab =
    rawTab === 'dub_watch'
      ? 'dub_watch'
      : rawTab === 'following'
        ? 'following'
        : rawTab && LIBRARY_STATUSES.some((s) => s.value === rawTab)
          ? (rawTab as Exclude<LibraryTab, 'dub_watch' | 'following'>)
          : 'watching';

  const rawFollowingPage = Number.parseInt(searchParams.get('fpage') || '1', 10);
  const followingPage =
    Number.isInteger(rawFollowingPage) && rawFollowingPage >= 1 ? rawFollowingPage : 1;

  const [isTabPending, startTabTransition] = useTransition();
  const [pendingTab, setPendingTab] = useState<LibraryTab | null>(null);

  useEffect(() => {
    if (!pendingTab) return;
    if (activeTab === pendingTab || !isTabPending) {
      const id = window.setTimeout(() => {
        setPendingTab(null);
        doneTopLoader('library-tab');
      }, 0);
      return () => window.clearTimeout(id);
    }
  }, [activeTab, pendingTab, isTabPending]);

  useEffect(() => {
    const onPopState = () => {
      setPendingTab(null);
      doneTopLoader('library-tab');
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      doneTopLoader('library-tab');
    };
  }, []);

  const handleTabChange = (tab: LibraryTab) => {
    if (tab === activeTab && !pendingTab) {
      doneTopLoader('library-tab');
      return;
    }
    if (tab === pendingTab) return;
    setPage(1);
    setPendingTab(tab);
    startTopLoader({
      id: 'library-tab',
      slowAfterMs: 8000,
      timeoutMs: 15000,
      timeoutMessage: 'Could not switch tabs. Please try again.',
      onRetry: () => {
        startTabTransition(() => {
          router.replace(`/library?tab=${tab}`, { scroll: false });
        });
      },
    });
    startTabTransition(() => {
      router.replace(`/library?tab=${tab}`, { scroll: false });
    });
  };

  const { showToast } = useToast();
  const [view, setView] = useState<'list' | 'grid'>('grid');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('updated');
  const [typeFilter, setTypeFilter] = useState<LibraryTypeFilter>('all');
  const [tagFilter, setTagFilter] = useState('');
  const [page, setPage] = useState(1);
  const gridTopRef = useRef<HTMLDivElement>(null);
  const [editingEntry, setEditingEntry] = useState<LibraryEntry | null>(null);
  const [removingEntry, setRemovingEntry] = useState<LibraryEntry | null>(null);
  const [enrichedMap, setEnrichedMap] = useState<Record<number, Anime>>({});
  const [seriesByAnimeId, setSeriesByAnimeId] = useState<Map<number, ClientSeriesInfo>>(
    () => new Map(),
  );
  const [stackSeasons, setStackSeasons] = useState<boolean>(true);
  const [excludedIds, setExcludedIds] = useState<Set<number>>(() => new Set());
  const [openStackKey, setOpenStackKey] = useState<string | null>(null);
  const [refreshingSeries, setRefreshingSeries] = useState(false);
  const [refreshProgress, setRefreshProgress] = useState<{ done: number; total: number } | null>(null);
  const [refreshCooldownSec, setRefreshCooldownSec] = useState(0);
  const requestedSeriesBuildRef = useRef<Set<number>>(new Set());
  const seriesByAnimeIdRef = useRef(seriesByAnimeId);
  const stackSeasonsRef = useRef(stackSeasons);
  const excludedIdsRef = useRef(excludedIds);

  useEffect(() => {
    seriesByAnimeIdRef.current = seriesByAnimeId;
  }, [seriesByAnimeId]);
  useEffect(() => {
    stackSeasonsRef.current = stackSeasons;
  }, [stackSeasons]);
  useEffect(() => {
    excludedIdsRef.current = excludedIds;
  }, [excludedIds]);

  useEffect(() => {
    let saved: string | null = null;
    let savedStack: string | null = null;
    let savedSort: string | null = null;
    try {
      saved = window.localStorage.getItem('animyx:library-view');
      savedStack = window.localStorage.getItem('animyx:stack-seasons');
      savedSort = window.localStorage.getItem('animyx:library-sort');
    } catch {
      // Ignore storage access errors
    }
    const cached = user ? readSeriesBrowserCache(user.id) : null;
    const validSort = isValidSortKey(savedSort) ? savedSort : null;
    if (
      saved === 'grid' ||
      saved === 'list' ||
      savedStack === '0' ||
      savedStack === '1' ||
      validSort ||
      cached ||
      !user
    ) {
      const raf = window.requestAnimationFrame(() => {
        if (saved === 'grid' || saved === 'list') setView(saved);
        if (validSort) setSortBy(validSort);
        if (!user) {
          setSeriesByAnimeId(new Map());
          setExcludedIds(new Set());
          if (savedStack === '0') setStackSeasons(false);
          if (savedStack === '1') setStackSeasons(true);
          return;
        }
        if (cached) {
          setSeriesByAnimeId(seriesListToMap(cached.series));
          setExcludedIds(new Set(cached.excludedIds));
          if (typeof cached.stackSeasons === 'boolean') {
            setStackSeasons(cached.stackSeasons);
          } else if (savedStack === '0' || savedStack === '1') {
            setStackSeasons(savedStack === '1');
          }
        } else if (savedStack === '0' || savedStack === '1') {
          setStackSeasons(savedStack === '1');
        }
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [user]);

  useEffect(() => {
    if (refreshCooldownSec <= 0) return;
    const id = window.setTimeout(() => {
      setRefreshCooldownSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [refreshCooldownSec]);

  const toggleView = (next: 'list' | 'grid') => {
    setView(next);
    setPage(1);
    try {
      window.localStorage.setItem('animyx:library-view', next);
    } catch {
      // Ignore storage errors
    }
  };

  const handleSearchChange = (next: string) => {
    setSearch(next);
    setPage(1);
  };

  const handleSortChange = (next: SortKey) => {
    const valid = isValidSortKey(next) ? next : 'updated';
    setSortBy(valid);
    setPage(1);
    try {
      window.localStorage.setItem('animyx:library-sort', valid);
    } catch {
      // Ignore storage errors
    }
  };

  const handleTypeChange = (next: LibraryTypeFilter) => {
    setTypeFilter(next);
    setPage(1);
  };

  const handleTagChange = (next: string) => {
    setTagFilter(next);
    setPage(1);
  };

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    gridTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const allEntries = useMemo(() => Array.from(entries.values()), [entries]);

  const counts = useMemo(() => {
    const map: Record<LibraryStatus, number> = {
      watching: 0,
      completed: 0,
      plan_to_watch: 0,
    };
    for (const e of allEntries) {
      if (e.status in map) map[e.status] += 1;
    }
    return map;
  }, [allEntries]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const e of allEntries) {
      for (const t of e.tags ?? []) set.add(t);
    }
    return Array.from(set).sort();
  }, [allEntries]);

  const filtered = useMemo(() => {
    if (activeTab === 'dub_watch') return [];
    const q = search.trim().toLowerCase();
    const list = allEntries.filter((e) => {
      if (e.status !== activeTab) return false;
      if (q && !(e.title || `anime #${e.anilist_id}`).toLowerCase().includes(q)) return false;
      if (tagFilter && !(e.tags ?? []).includes(tagFilter)) return false;
      if (!matchesLibraryType(e.format, typeFilter)) return false;
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'title') return (a.title || '').localeCompare(b.title || '');
      if (sortBy === 'rating') return (b.rating ?? 0) - (a.rating ?? 0);
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });
    return list;
  }, [allEntries, activeTab, search, tagFilter, typeFilter, sortBy]);

  const completedEntries = useMemo(
    () => allEntries.filter((e) => e.status === 'completed'),
    [allEntries],
  );

  // Stage 1: Load saved series groups for Completed tab (Grid view shows seasons side by side).
  // Never blocks initial card rendering or shows an error screen if migration 0016 isn't applied yet.
  const completedIdsKey = useMemo(
    () => completedEntries.map((e) => e.anilist_id).sort((a, b) => a - b).join(','),
    [completedEntries],
  );

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const ids =
      activeTab === 'completed' && completedIdsKey
        ? completedIdsKey.split(',').map(Number).filter(Boolean)
        : [];

    const stackStatePromise = getUserStackStateAction();
    const groupsPromise =
      ids.length > 0
        ? getCompletedSeriesGroupsAction(ids)
        : Promise.resolve({ ready: false, series: [] as ClientSeriesInfo[], deferredIds: [] as number[] });

    void Promise.all([stackStatePromise, groupsPromise])
      .then(async ([stackRes, groupsRes]) => {
        if (cancelled) return;

        let nextStackSeasons = stackSeasonsRef.current;
        let nextExcludedIds = Array.from(excludedIdsRef.current);

        if (stackRes.ready) {
          if (typeof stackRes.stackSeasons === 'boolean') {
            nextStackSeasons = stackRes.stackSeasons;
            setStackSeasons(stackRes.stackSeasons);
            try {
              window.localStorage.setItem(
                'animyx:stack-seasons',
                stackRes.stackSeasons ? '1' : '0',
              );
            } catch {
              // Ignore storage errors
            }
          }
          nextExcludedIds = stackRes.excludedIds;
          setExcludedIds(new Set(stackRes.excludedIds));
          if (stackRes.cooldownRemainingSec > 0) {
            setRefreshCooldownSec(stackRes.cooldownRemainingSec);
          }
        }

        if (ids.length === 0 || !groupsRes.ready) {
          if (stackRes.ready) {
            writeSeriesBrowserCache(user.id, {
              updatedAt: Date.now(),
              series: mapToUniqueSeriesList(seriesByAnimeIdRef.current),
              stackSeasons: nextStackSeasons,
              excludedIds: nextExcludedIds,
            });
          }
          return;
        }

        // Apply saved DB series together with stack state in one update
        let mergedSeriesMap = new Map(seriesByAnimeIdRef.current);
        if (groupsRes.series.length > 0) {
          for (const s of groupsRes.series) {
            for (const m of s.members) {
              mergedSeriesMap.set(m.anilist_id, s);
            }
          }
          setSeriesByAnimeId(mergedSeriesMap);
        }

        writeSeriesBrowserCache(user.id, {
          updatedAt: Date.now(),
          series: mapToUniqueSeriesList(mergedSeriesMap),
          stackSeasons: nextStackSeasons,
          excludedIds: nextExcludedIds,
        });

        const knownIds = new Set<number>(groupsRes.deferredIds);
        for (const s of groupsRes.series) {
          for (const m of s.members) knownIds.add(m.anilist_id);
        }

        const missingIds = ids.filter(
          (id) => !knownIds.has(id) && !requestedSeriesBuildRef.current.has(id),
        );
        if (missingIds.length === 0) return;

        // Build missing groups in background batches, then merge into the grid once
        const newlyBuilt: ClientSeriesInfo[] = [];
        for (let i = 0; i < missingIds.length; i += 12) {
          if (cancelled) break;
          const batch = missingIds.slice(i, i + 12);
          for (const id of batch) requestedSeriesBuildRef.current.add(id);
          const built = await buildMissingSeriesBatchAction(batch);
          if (cancelled || !built.ready) break;
          newlyBuilt.push(...built.series);
        }

        if (!cancelled && newlyBuilt.length > 0) {
          mergedSeriesMap = new Map(seriesByAnimeIdRef.current);
          for (const s of newlyBuilt) {
            for (const m of s.members) {
              mergedSeriesMap.set(m.anilist_id, s);
            }
          }
          setSeriesByAnimeId(mergedSeriesMap);
          writeSeriesBrowserCache(user.id, {
            updatedAt: Date.now(),
            series: mapToUniqueSeriesList(mergedSeriesMap),
            stackSeasons: stackSeasonsRef.current,
            excludedIds: Array.from(excludedIdsRef.current),
          });
        }
      })
      .catch(() => {
        // Non-fatal: always keep showing cached/normal cards
      });

    return () => {
      cancelled = true;
    };
  }, [user, activeTab, completedIdsKey]);

  const completedGrouped = useMemo(() => {
    if (activeTab !== 'completed') return null;
    return groupCompletedEntries(completedEntries, seriesByAnimeId, {
      search,
      tagFilter,
      typeFilter,
      sortBy,
      excludedIds,
      stackEnabled: stackSeasons,
    });
  }, [activeTab, completedEntries, seriesByAnimeId, search, tagFilter, typeFilter, sortBy, excludedIds, stackSeasons]);

  const activeOpenStack = useMemo(() => {
    if (!openStackKey || !completedGrouped) return null;
    const found = completedGrouped.groups.find(
      (g) => g.key === openStackKey && g.kind === 'stack',
    );
    return found ?? null;
  }, [openStackKey, completedGrouped]);

  const handleToggleStackSeasons = useCallback(() => {
    const next = !stackSeasons;
    setStackSeasons(next);
    setPage(1);
    if (!next) setOpenStackKey(null);
    try {
      window.localStorage.setItem('animyx:stack-seasons', next ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    if (user) {
      writeSeriesBrowserCache(user.id, {
        updatedAt: Date.now(),
        series: mapToUniqueSeriesList(seriesByAnimeIdRef.current),
        stackSeasons: next,
        excludedIds: Array.from(excludedIdsRef.current),
      });
    }
    void setStackSeasonsPreferenceAction(next);
  }, [stackSeasons, user]);

  const handleRemoveFromStack = useCallback(
    async (entry: LibraryEntry) => {
      const title = entry.title || `Anime #${entry.anilist_id}`;
      const nextExcluded = new Set(excludedIdsRef.current).add(entry.anilist_id);
      setExcludedIds(nextExcluded);
      if (user) {
        writeSeriesBrowserCache(user.id, {
          updatedAt: Date.now(),
          series: mapToUniqueSeriesList(seriesByAnimeIdRef.current),
          stackSeasons: stackSeasonsRef.current,
          excludedIds: Array.from(nextExcluded),
        });
      }

      const res = await setSeriesOverrideAction(entry.anilist_id, true);
      if (!res.ok) {
        setExcludedIds((prev) => {
          const rollback = new Set(prev);
          rollback.delete(entry.anilist_id);
          return rollback;
        });
        showToast('Could not remove from stack. Try again.', 'error');
        return;
      }

      showToast(`Removed ${title} from stack`, 'info', {
        label: 'Undo',
        onClick: () => {
          setExcludedIds((prev) => {
            const next = new Set(prev);
            next.delete(entry.anilist_id);
            return next;
          });
          void setSeriesOverrideAction(entry.anilist_id, false);
        },
      });
    },
    [showToast, user],
  );

  const handleAddBackToStack = useCallback(
    async (anilistId: number) => {
      const nextExcluded = new Set(excludedIdsRef.current);
      nextExcluded.delete(anilistId);
      setExcludedIds(nextExcluded);
      if (user) {
        writeSeriesBrowserCache(user.id, {
          updatedAt: Date.now(),
          series: mapToUniqueSeriesList(seriesByAnimeIdRef.current),
          stackSeasons: stackSeasonsRef.current,
          excludedIds: Array.from(nextExcluded),
        });
      }
      const res = await setSeriesOverrideAction(anilistId, false);
      if (!res.ok) {
        setExcludedIds((prev) => new Set(prev).add(anilistId));
        showToast('Could not add back to stack. Try again.', 'error');
        return;
      }
      showToast('Added back to stack', 'success');
    },
    [showToast, user],
  );

  const handleMarkSeasonCompleted = useCallback(
    async (member: SeriesMemberRecord) => {
      const prev = entries.get(member.anilist_id);
      const enriched = enrichedMap[member.anilist_id];
      const snapshot = {
        title: member.title,
        image_url: member.image_url,
        format: member.format,
        episodes_total: member.episodes,
        airing_status: member.raw_status ?? 'Finished',
        year: member.year,
        ...(enriched?.studios?.length ? { studios: enriched.studios } : {}),
      };

      const ok = await updateLibraryEntry(
        member.anilist_id,
        { status: 'completed' },
        snapshot,
      );
      if (!ok) return;

      showToast(`Marked ${member.title} as Completed`, 'success', {
        label: 'Undo',
        onClick: () => {
          if (!prev) {
            void removeLibraryEntry(member.anilist_id);
          } else {
            void updateLibraryEntry(
              member.anilist_id,
              {
                status: prev.status,
                rating: prev.rating,
                tags: prev.tags,
                notes: prev.notes,
              },
              snapshot,
            );
          }
        },
      });
    },
    [entries, enrichedMap, updateLibraryEntry, removeLibraryEntry, showToast],
  );

  const excludedCompletedEntries = useMemo(
    () => completedEntries.filter((e) => excludedIds.has(e.anilist_id)),
    [completedEntries, excludedIds],
  );

  const handleRefreshSeries = useCallback(async () => {
    if (refreshingSeries || refreshCooldownSec > 0 || completedEntries.length === 0) return;
    setRefreshingSeries(true);

    // Pick one seed per known series root + any ungrouped completed IDs
    const seeds = new Set<number>();
    for (const e of completedEntries) {
      const s = seriesByAnimeId.get(e.anilist_id);
      seeds.add(s ? s.rootAnilistId : e.anilist_id);
    }

    const seedList = Array.from(seeds);
    setRefreshProgress({ done: 0, total: seedList.length });

    let continuationToken: string | undefined;
    let totalRefreshed = 0;
    let totalFailed = 0;
    let cooldownBlocked = false;
    const collectedSeries: ClientSeriesInfo[] = [];

    try {
      for (let i = 0; i < seedList.length; i += REFRESH_BATCH_SIZE) {
        const batch = seedList.slice(i, i + REFRESH_BATCH_SIZE);
        const res = await refreshUserCompletedSeriesAction(batch, { continuationToken });
        if (res.cooldownRemainingSec > 0) {
          setRefreshCooldownSec(res.cooldownRemainingSec);
        }
        if (res.continuationToken) {
          continuationToken = res.continuationToken;
        }

        if (!res.ok && res.cooldownRemainingSec > 0 && res.refreshed === 0 && res.failed === 0) {
          cooldownBlocked = true;
          break;
        }

        totalRefreshed += res.refreshed;
        totalFailed += res.failed;
        if (res.series.length > 0) {
          collectedSeries.push(...res.series);
        }

        setRefreshProgress({
          done: Math.min(seedList.length, i + batch.length),
          total: seedList.length,
        });

        if (i + REFRESH_BATCH_SIZE < seedList.length) {
          await new Promise((resolve) => window.setTimeout(resolve, REFRESH_BATCH_DELAY_MS));
        }
      }

      if (cooldownBlocked && totalRefreshed === 0) {
        showToast('Series refresh is on cooldown. Try again shortly.', 'info');
        return;
      }

      if (collectedSeries.length > 0) {
        const nextMap = new Map(seriesByAnimeIdRef.current);
        for (const s of collectedSeries) {
          for (const m of s.members) {
            nextMap.set(m.anilist_id, s);
          }
        }
        setSeriesByAnimeId(nextMap);
        if (user) {
          writeSeriesBrowserCache(user.id, {
            updatedAt: Date.now(),
            series: mapToUniqueSeriesList(nextMap),
            stackSeasons: stackSeasonsRef.current,
            excludedIds: Array.from(excludedIdsRef.current),
          });
        }
      }

      if (totalFailed > 0 && totalRefreshed > 0) {
        showToast(
          `Refreshed ${totalRefreshed} series; ${totalFailed} could not be updated right now.`,
          'info',
        );
      } else if (totalFailed > 0 && totalRefreshed === 0) {
        showToast('AniList is busy right now. Showing saved stacks.', 'info');
      } else {
        showToast('Series stacks refreshed', 'success');
      }
    } catch {
      if (collectedSeries.length > 0) {
        const nextMap = new Map(seriesByAnimeIdRef.current);
        for (const s of collectedSeries) {
          for (const m of s.members) {
            nextMap.set(m.anilist_id, s);
          }
        }
        setSeriesByAnimeId(nextMap);
      }
      showToast('AniList is busy right now. Showing saved stacks.', 'info');
    } finally {
      setRefreshingSeries(false);
      setRefreshProgress(null);
    }
  }, [refreshingSeries, refreshCooldownSec, completedEntries, seriesByAnimeId, showToast, user]);

  const gridEntries = useMemo(
    () =>
      activeTab === 'completed' && completedGrouped
        ? completedGrouped.orderedEntries
        : filtered,
    [activeTab, completedGrouped, filtered],
  );

  const isCompletedGrid = activeTab === 'completed' && view === 'grid' && Boolean(completedGrouped);
  const paginatedGroups = useMemo(
    () =>
      isCompletedGrid && completedGrouped
        ? paginateLibraryItems(completedGrouped.groups, page, LIBRARY_PAGE_SIZE)
        : null,
    [isCompletedGrid, completedGrouped, page],
  );
  const paginatedEntries = useMemo(
    () =>
      !isCompletedGrid
        ? paginateLibraryItems(view === 'grid' ? gridEntries : filtered, page, LIBRARY_PAGE_SIZE)
        : null,
    [isCompletedGrid, view, gridEntries, filtered, page],
  );
  const activeSafePage = paginatedGroups?.page ?? paginatedEntries?.page ?? 1;
  const activeTotalPages = paginatedGroups?.totalPages ?? paginatedEntries?.totalPages ?? 1;
  const hasVisibleItems = isCompletedGrid
    ? (completedGrouped?.groups.length ?? 0) > 0
    : filtered.length > 0;

  const sortedDubWatches = useMemo(() => {
    const items = Array.from(dubWatches.values());
    // Newly dubbed ones sort first (partial/full with dub_updated_at desc), then waiting by updated_at desc
    items.sort((a, b) => {
      const aDubbed = a.last_dub_status !== 'none' ? 1 : 0;
      const bDubbed = b.last_dub_status !== 'none' ? 1 : 0;
      if (aDubbed !== bDubbed) return bDubbed - aDubbed;
      if (aDubbed && bDubbed) {
        const aDubTime = a.dub_updated_at ? new Date(a.dub_updated_at).getTime() : 0;
        const bDubTime = b.dub_updated_at ? new Date(b.dub_updated_at).getTime() : 0;
        if (aDubTime !== bDubTime) return bDubTime - aDubTime;
      }
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });
    return items;
  }, [dubWatches]);

  const enrichedIdsRef = useRef<Set<number>>(new Set());

  const filteredIdsKey =
    activeTab === 'dub_watch'
      ? sortedDubWatches.map((d) => d.anilist_id).join(',')
      : filtered.map((e) => e.anilist_id).join(',');

  useEffect(() => {
    if (!filteredIdsKey) return;
    const ids = filteredIdsKey
      .split(',')
      .map(Number)
      .filter((id) => Boolean(id) && !enrichedIdsRef.current.has(id));
    if (ids.length === 0) return;

    let cancelled = false;
    void getBatchedAnimeCardsAction(ids)
      .then((map) => {
        if (cancelled) return;
        for (const id of ids) enrichedIdsRef.current.add(id);
        setEnrichedMap((prev) => ({ ...prev, ...map }));
      })
      .catch(() => {
        // Keep existing snapshot card data silently if enrichment fails
      });
    return () => {
      cancelled = true;
    };
  }, [filteredIdsKey]);

  const sortedFollows = useMemo(() => Array.from(follows.values()), [follows]);

  const handleUnfollowWithUndo = useCallback(
    async (entry: import('@/components/providers/LibraryProvider').ReleaseFollowEntry) => {
      const snap = {
        mal_id: entry.mal_id ?? null,
        title: entry.title ?? undefined,
        image_url: entry.image_url ?? undefined,
        format: entry.format ?? undefined,
        episodes_total: entry.episodes_total ?? undefined,
        genres: entry.genres ?? [],
        airing_status: entry.airing_status ?? 'Not yet aired',
        start_date: entry.start_date ?? null,
      };
      await toggleFollow(entry.anilist_id, snap);
      showToast(`Unfollowed ${entry.title || `Anime #${entry.anilist_id}`}`, 'info', {
        label: 'Undo',
        onClick: () => {
          void toggleFollow(entry.anilist_id, snap);
        },
      });
    },
    [toggleFollow, showToast],
  );

  const tabItems: StatusTabItem[] = [
    ...LIBRARY_STATUSES.map((s) => ({
      key: s.value as Exclude<LibraryTab, 'dub_watch' | 'following'>,
      label: s.label,
      count: counts[s.value],
      dotColor: STATUS_DOT[s.value as Exclude<LibraryTab, 'dub_watch' | 'following'>],
    })),
    {
      key: 'following',
      label: 'Following',
      count: follows.size,
      dotColor: '#38bdf8',
    },
    {
      key: 'dub_watch',
      label: 'Dub Watch',
      count: dubWatches.size,
      dotColor: '#f0abfc',
    },
  ];

  if ((authLoading || dataLoading) && allEntries.length === 0 && dubWatches.size === 0 && follows.size === 0) {
    return <AnimeRowSkeleton count={6} />;
  }

  if (dataError && allEntries.length === 0 && dubWatches.size === 0 && follows.size === 0) {
    return (
      <div className="py-8">
        <ErrorState
          title="Could not load your library"
          message={dataError}
          onRetry={() => void retryLoadUserData()}
        />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="theme-anime w-full pb-14">
        <LibraryHero view={view} onViewChange={toggleView} showViewToggle={false} />
        <StatusTabs
          items={tabItems}
          activeKey={pendingTab ?? activeTab}
          onChange={handleTabChange}
        />
        <div className="mt-6">
          <EmptyState
            icon={Bookmark}
            title={
              activeTab === 'dub_watch'
                ? 'Sign in to view Dub Watch'
                : activeTab === 'following'
                  ? 'Sign in to view Following'
                  : 'Sign in to view your library'
            }
            message="Your tracked anime, ratings, followed releases, and dub alerts are saved to your account."
            actionLabel="Sign in"
            actionHref={`/login?next=/library?tab=${activeTab}`}
            secondaryActionLabel="Create account"
            secondaryActionHref="/signup"
          />
        </div>
      </div>
    );
  }

  const hasFilters = Boolean(search.trim() || tagFilter || typeFilter !== 'all');
  const animationKey = `${activeTab}-${view}`;

  const isSwitchingTab = Boolean(pendingTab && pendingTab !== activeTab);

  return (
    <div className="theme-anime w-full pb-14">
      <LibraryHero
        view={view}
        onViewChange={toggleView}
        showViewToggle={(pendingTab ?? activeTab) !== 'dub_watch' && (pendingTab ?? activeTab) !== 'following'}
      />

      <StatusTabs
        items={tabItems}
        activeKey={pendingTab ?? activeTab}
        onChange={handleTabChange}
      />

      {isSwitchingTab ? (
        <div className="mt-[26px]" aria-busy="true" aria-label="Loading library tab">
          <AnimeRowSkeleton count={6} />
        </div>
      ) : activeTab === 'following' ? (
        sortedFollows.length === 0 ? (
          <div className="mt-[26px]">
            <LibraryEmptyState variant="following" />
          </div>
        ) : (
          <FollowingGrid
            items={sortedFollows}
            currentPage={followingPage}
            onPageChange={(nextPage) => {
              const qs = nextPage > 1 ? `?tab=following&fpage=${nextPage}` : '?tab=following';
              router.replace(`/library${qs}`, { scroll: false });
            }}
            onUnfollow={(entry) => void handleUnfollowWithUndo(entry)}
          />
        )
      ) : activeTab === 'dub_watch' ? (
        sortedDubWatches.length === 0 ? (
          <div className="mt-[26px]">
            <LibraryEmptyState variant="dub_watch" />
          </div>
        ) : (
          <DubWatchGrid
            items={sortedDubWatches}
            enrichedMap={enrichedMap}
            animationKey="dub_watch"
            onRemove={(id) => void removeDubWatch(id)}
          />
        )
      ) : (
        <>
          <LibraryToolbar
            search={search}
            onSearchChange={handleSearchChange}
            sortBy={sortBy}
            onSortChange={handleSortChange}
            typeFilter={typeFilter}
            onTypeChange={handleTypeChange}
            tagFilter={tagFilter}
            onTagChange={handleTagChange}
            allTags={allTags}
          />

          <div ref={gridTopRef} className="scroll-mt-20" />

          {activeTab === 'completed' && view === 'grid' && completedGrouped && completedGrouped.animeCount > 0 && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-0.5">
              <p className="text-xs font-medium text-[#a9a5c4] tabular-nums">
                {completedGrouped.animeCount} anime · {completedGrouped.cardCount}{' '}
                {completedGrouped.cardCount === 1 ? 'card' : 'cards'}
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                {excludedCompletedEntries.length > 0 && (
                  <Dropdown
                    ariaLabel="Restore unstacked seasons"
                    value=""
                    searchable={excludedCompletedEntries.length > 8}
                    onChange={(val) => {
                      const id = Number(val);
                      if (id > 0) void handleAddBackToStack(id);
                    }}
                    options={excludedCompletedEntries.map((e) => ({
                      value: String(e.anilist_id),
                      label: `Add back: ${e.title || `Anime #${e.anilist_id}`}`,
                    }))}
                    renderTrigger={() => (
                      <span className="inline-flex items-center gap-1.5">
                        <RotateCcw className="h-3.5 w-3.5 text-[#c084fc]" aria-hidden="true" />
                        <span>Unstacked ({excludedCompletedEntries.length})</span>
                      </span>
                    )}
                    triggerClassName="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--ax-line)] bg-[var(--ax-card)] px-3 text-xs font-medium text-[#e9d5ff] transition-colors hover:border-[var(--ax-violet)] cursor-pointer"
                  />
                )}

                <button
                  type="button"
                  disabled={refreshingSeries || refreshCooldownSec > 0}
                  onClick={() => void handleRefreshSeries()}
                  title={
                    refreshCooldownSec > 0
                      ? `Refresh available in ${Math.ceil(refreshCooldownSec / 60)}m`
                      : 'Check AniList for new seasons'
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--ax-line)] bg-[var(--ax-card)] px-3 text-xs font-medium text-[#b9b5d6] transition-colors hover:border-[var(--ax-violet)] hover:text-white disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
                >
                  {refreshingSeries ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#c084fc]" aria-hidden="true" />
                  ) : (
                    <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {refreshingSeries
                      ? refreshProgress && refreshProgress.total > 0
                        ? `Refreshing ${refreshProgress.done}/${refreshProgress.total}…`
                        : 'Refreshing…'
                      : refreshCooldownSec > 0
                        ? `Refresh (${Math.ceil(refreshCooldownSec / 60)}m)`
                        : 'Refresh'}
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={stackSeasons}
                  onClick={handleToggleStackSeasons}
                  className={cn(
                    'flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors cursor-pointer',
                    stackSeasons
                      ? 'border-[rgba(168,85,247,0.55)] bg-[rgba(124,58,237,0.16)] text-white'
                      : 'border-[var(--ax-line)] bg-[var(--ax-card)] text-[var(--ax-muted)] hover:border-[var(--ax-violet)] hover:text-white',
                  )}
                >
                  <Layers className="h-3.5 w-3.5 text-[#e879f9]" aria-hidden="true" />
                  <span>Stack seasons</span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'relative h-4 w-7 rounded-full transition-colors',
                      stackSeasons
                        ? 'bg-[linear-gradient(135deg,#7c3aed,#c026d3)]'
                        : 'bg-[#2a2940]',
                    )}
                  >
                    <span
                      className={cn(
                        'absolute top-[2px] h-3 w-3 rounded-full transition-all',
                        stackSeasons ? 'left-[14px] bg-white' : 'left-[2px] bg-[#8f8ab5]',
                      )}
                    />
                  </span>
                </button>
              </div>
            </div>
          )}

          {!hasVisibleItems ? (
            <div className="mt-[26px]">
              {hasFilters ? (
                <LibraryEmptyState
                  variant="filtered"
                  onClearFilters={() => {
                    setSearch('');
                    setTypeFilter('all');
                    setTagFilter('');
                    setPage(1);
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
            <>
              <LibraryGrid
                entries={paginatedEntries?.items ?? gridEntries}
                groups={isCompletedGrid ? paginatedGroups?.items : undefined}
                enrichedMap={enrichedMap}
                animationKey={`${animationKey}-${stackSeasons ? 'stacked' : 'flat'}-p${activeSafePage}`}
                onEdit={setEditingEntry}
                onOpenStack={(group) => setOpenStackKey(group.key)}
              />
              {activeTotalPages > 1 && (
                <div className="mt-8">
                  <Paginator
                    mode="exact"
                    currentPage={activeSafePage}
                    totalPages={activeTotalPages}
                    hasNextPage={activeSafePage < activeTotalPages}
                    onPageChange={handlePageChange}
                  />
                </div>
              )}
            </>
          ) : (
            <>
              <LibraryList
                entries={paginatedEntries?.items ?? filtered}
                enrichedMap={enrichedMap}
                animationKey={`${animationKey}-p${activeSafePage}`}
                onUpdate={async (id, patch) => {
                  await updateLibraryEntry(id, patch);
                }}
                onEdit={setEditingEntry}
                onConfirmRemove={setRemovingEntry}
              />
              {activeTotalPages > 1 && (
                <div className="mt-8">
                  <Paginator
                    mode="exact"
                    currentPage={activeSafePage}
                    totalPages={activeTotalPages}
                    hasNextPage={activeSafePage < activeTotalPages}
                    onPageChange={handlePageChange}
                  />
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Opened Series Stack Modal / Bottom Sheet */}
      <StackDetailModal
        group={activeOpenStack}
        enrichedMap={enrichedMap}
        allEntries={entries}
        excludedIds={excludedIds}
        onClose={() => setOpenStackKey(null)}
        onEditEntry={(entry) => setEditingEntry(entry)}
        onRemoveFromStack={(entry) => void handleRemoveFromStack(entry)}
        onAddBackToStack={(anilistId) => void handleAddBackToStack(anilistId)}
        onMarkCompleted={handleMarkSeasonCompleted}
      />

      {/* Edit Notes / Tags Sheet */}
      {editingEntry && (
        <LibraryEditModal
          entry={editingEntry}
          onClose={() => setEditingEntry(null)}
          onSave={async (malId, patch) => {
            return updateLibraryEntry(malId, patch);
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
