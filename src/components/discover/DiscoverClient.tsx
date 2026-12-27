'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, Loader2 } from 'lucide-react';
import {
  getAnimeGenresAndThemesAction,
  getStudiosAndCreatorsAction,
} from '@/lib/actions/studios';
import type { DiscoverResult } from '@/lib/anilist/discover';
import type { StudioOrCreatorItem } from '@/lib/anilist/features';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { StudiosClient } from '@/components/studios/StudiosClient';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { AnimeCardSkeleton } from '@/components/ui/Skeletons';
import { cn, getPreferredScrollBehavior } from '@/lib/utils';
import {
  doneTopLoader,
  failTopLoader,
  pulseTopLoader,
  startTopLoader,
} from '@/lib/topLoader';
import { DiscoverHero } from './DiscoverHero';
import { FilterPanel, type DiscoverFilterValues } from './FilterPanel';
import { Paginator } from './Paginator';

export type ExploreTabKey = 'anime' | 'studios' | 'creators';

interface DiscoverClientProps {
  initialResult: DiscoverResult;
  genres: string[];
  themes: string[];
  initialValues: DiscoverFilterValues;
  initialSeed?: string;
  initialTab?: ExploreTabKey;
  hasInitialAnime?: boolean;
  hasInitialStudios?: boolean;
  studios?: StudioOrCreatorItem[];
  creators?: StudioOrCreatorItem[];
}

function makeSeed(): string {
  return Math.random().toString(36).slice(2, 8);
}

function computeIsShuffle(vals: DiscoverFilterValues): boolean {
  return Boolean(
    !vals.q.trim() &&
      !vals.genres.trim() &&
      !vals.tags.trim() &&
      !vals.year.trim() &&
      !vals.season.trim() &&
      !vals.type.trim() &&
      !vals.status.trim() &&
      !vals.min_score.trim() &&
      (!vals.order_by || vals.order_by === 'shuffle'),
  );
}

function buildQueryParams(
  vals: DiscoverFilterValues,
  page: number,
  seed?: string,
  tab: ExploreTabKey = 'anime',
): URLSearchParams {
  const sp = new URLSearchParams();
  if (tab !== 'anime') {
    sp.set('tab', tab);
    return sp;
  }
  if (vals.q.trim()) sp.set('q', vals.q.trim());
  if (vals.genres) sp.set('genres', vals.genres);
  if (vals.tags) sp.set('tags', vals.tags);
  if (vals.year) sp.set('year', vals.year);
  if (vals.season) sp.set('season', vals.season);
  if (vals.type) sp.set('type', vals.type);
  if (vals.status) sp.set('status', vals.status);
  if (vals.min_score) sp.set('min_score', vals.min_score);

  const isShuffle = computeIsShuffle(vals);
  if (!isShuffle && vals.order_by && vals.order_by !== 'shuffle') {
    sp.set('order_by', vals.order_by);
  }
  if (!isShuffle && page > 1) {
    sp.set('page', String(page));
  }
  if (isShuffle && seed) {
    sp.set('seed', seed);
  }
  return sp;
}

function parseValuesFromSearch(search: string): {
  vals: DiscoverFilterValues;
  page: number;
  seed?: string;
  tab: ExploreTabKey;
} {
  const sp = new URLSearchParams(search);
  const rawTab = sp.get('tab');
  const tab: ExploreTabKey =
    rawTab === 'studios' || rawTab === 'creators' ? rawTab : 'anime';
  const q = sp.get('q') ?? '';
  const orderRaw = sp.get('order_by') ?? '';
  const vals: DiscoverFilterValues = {
    q,
    genres: sp.get('genres') ?? '',
    tags: sp.get('tags') ?? '',
    year: sp.get('year') ?? '',
    season: sp.get('season') ?? '',
    type: sp.get('type') ?? '',
    status: sp.get('status') === 'upcoming' ? '' : (sp.get('status') ?? ''),
    min_score: sp.get('min_score') ?? '',
    order_by: orderRaw || (q.trim() ? 'relevance' : 'shuffle'),
  };
  const page = Math.max(1, Number.parseInt(sp.get('page') || '1', 10) || 1);
  const seed = sp.get('seed') ?? undefined;
  return { vals, page, seed, tab };
}

const MAX_CLIENT_CACHE = 60;

export function DiscoverClient({
  initialResult,
  genres,
  themes,
  initialValues,
  initialSeed,
  initialTab = 'anime',
  hasInitialAnime = true,
  hasInitialStudios = true,
  studios = [],
  creators = [],
}: DiscoverClientProps) {
  const [activeTab, setActiveTab] = useState<ExploreTabKey>(initialTab);
  const [values, setValues] = useState<DiscoverFilterValues>(initialValues);
  const [page, setPage] = useState<number>(initialResult.currentPage);
  const [seed, setSeed] = useState<string | undefined>(initialSeed);
  const [result, setResult] = useState<DiscoverResult>(initialResult);
  const [lazyGenres, setLazyGenres] = useState<string[]>([]);
  const [lazyThemes, setLazyThemes] = useState<string[]>([]);
  const [lazyStudios, setLazyStudios] = useState<StudioOrCreatorItem[] | null>(null);
  const [lazyCreators, setLazyCreators] = useState<StudioOrCreatorItem[] | null>(null);
  const [studiosLoading, setStudiosLoading] = useState<boolean>(false);
  const studiosInFlightRef = useRef<boolean>(false);
  const animeLoadedRef = useRef<boolean>(hasInitialAnime);
  const genresList = genres.length > 0 ? genres : lazyGenres;
  const themesList = themes.length > 0 ? themes : lazyThemes;
  const studiosData = hasInitialStudios ? studios : (lazyStudios ?? studios);
  const creatorsData = hasInitialStudios ? creators : (lazyCreators ?? creators);
  const studiosLoaded = hasInitialStudios || lazyStudios !== null;
  const [loading, setLoading] = useState<boolean>(false);
  const [slowLoading, setSlowLoading] = useState<boolean>(false);
  const [errorState, setErrorState] = useState<{
    message: string;
    isRateLimit?: boolean;
  } | null>(null);

  const cacheRef = useRef<Map<string, DiscoverResult>>(new Map());
  const debounceRef = useRef<number | null>(null);
  const slowTimerRef = useRef<number | null>(null);
  const timeoutTimerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const runFetchRef = useRef<
    | ((
        nextVals: DiscoverFilterValues,
        nextPage: number,
        nextSeed: string | undefined,
        opts?: { debounceMs?: number; historyMode?: 'push' | 'replace' | 'none' },
      ) => void)
    | null
  >(null);

  const clearRequestTimers = useCallback(() => {
    if (slowTimerRef.current !== null) {
      window.clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
    if (timeoutTimerRef.current !== null) {
      window.clearTimeout(timeoutTimerRef.current);
      timeoutTimerRef.current = null;
    }
    setSlowLoading(false);
  }, []);

  const setCache = useCallback((key: string, data: DiscoverResult) => {
    const cache = cacheRef.current;
    if (cache.has(key)) cache.delete(key);
    while (cache.size >= MAX_CLIENT_CACHE) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
    cache.set(key, data);
  }, []);

  // Seed client cache with initial SSR result and sync on external navigation (e.g. top bar search)
  const initialKey = buildQueryParams(
    initialValues,
    initialResult.currentPage,
    initialSeed,
    initialTab,
  ).toString();
  const prevInitialKeyRef = useRef<string>(initialKey);

  useEffect(() => {
    if (hasInitialAnime) {
      setCache(initialKey, initialResult);
    }
    if (prevInitialKeyRef.current !== initialKey) {
      prevInitialKeyRef.current = initialKey;
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      clearRequestTimers();
      abortRef.current?.abort();
      doneTopLoader('discover');
      setActiveTab(initialTab);
      setValues(initialValues);
      setPage(initialResult.currentPage);
      setSeed(initialSeed);
      setResult(initialResult);
      animeLoadedRef.current = hasInitialAnime;
      setLoading(false);
      setErrorState(null);
    }
  }, [
    initialKey,
    initialResult,
    initialValues,
    initialSeed,
    initialTab,
    hasInitialAnime,
    setCache,
    clearRequestTimers,
  ]);

  const runFetch = useCallback(
    (
      nextVals: DiscoverFilterValues,
      nextPage: number,
      nextSeed: string | undefined,
      opts: { debounceMs?: number; historyMode?: 'push' | 'replace' | 'none' } = {},
    ) => {
      const { debounceMs = 300, historyMode = 'push' } = opts;

      if (debounceRef.current) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      clearRequestTimers();
      abortRef.current?.abort();

      setValues(nextVals);
      setPage(nextPage);
      setSeed(nextSeed);
      setErrorState(null);

      const sp = buildQueryParams(nextVals, nextPage, nextSeed, 'anime');
      const qs = sp.toString();
      const pageUrl = qs ? `/explore?${qs}` : '/explore';

      if (historyMode === 'push') {
        window.history.pushState(null, '', pageUrl);
      } else if (historyMode === 'replace') {
        window.history.replaceState(null, '', pageUrl);
      }

      const cached = cacheRef.current.get(qs);
      if (cached) {
        setResult(cached);
        setPage(cached.currentPage);
        setLoading(false);
        doneTopLoader('discover');
        return;
      }

      const retryCurrent = () => {
        runFetchRef.current?.(nextVals, nextPage, nextSeed, {
          debounceMs: 0,
          historyMode: 'none',
        });
      };

      setLoading(true);
      const loaderToken = startTopLoader({
        id: 'discover',
        slowAfterMs: 8000,
        timeoutMs: 15000,
        timeoutMessage: 'Explore is taking too long to respond.',
        onRetry: retryCurrent,
      });

      const execute = async () => {
        const controller = new AbortController();
        abortRef.current = controller;
        let timedOut = false;

        slowTimerRef.current = window.setTimeout(() => {
          if (!controller.signal.aborted) setSlowLoading(true);
        }, 8000);

        timeoutTimerRef.current = window.setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, 15000);

        try {
          const res = await fetch(`/api/discover${qs ? `?${qs}` : ''}`, {
            signal: controller.signal,
          });
          clearRequestTimers();
          if (!res.ok) {
            const body = (await res.json().catch(() => ({}))) as {
              error?: string;
              code?: string;
            };
            if (controller.signal.aborted) return;
            const msg =
              body.error ||
              (res.status === 429
                ? 'AniList rate limit reached (30 req/min). Please wait a moment and try again.'
                : "Can't reach the anime service right now. Please try again.");
            setErrorState({
              message: msg,
              isRateLimit: res.status === 429 || body.code === 'RATE_LIMITED',
            });
            setLoading(false);
            failTopLoader(msg, retryCurrent, loaderToken);
            return;
          }

          const data = (await res.json()) as DiscoverResult;
          if (controller.signal.aborted) return;

          setCache(qs, data);
          if (data.currentPage !== nextPage) {
            const correctedQs = buildQueryParams(
              nextVals,
              data.currentPage,
              nextSeed,
            ).toString();
            setCache(correctedQs, data);
            window.history.replaceState(
              null,
              '',
              correctedQs ? `/explore?${correctedQs}` : '/explore',
            );
          }
          setResult(data);
          setPage(data.currentPage);
          setLoading(false);
          doneTopLoader(loaderToken);
        } catch (err) {
          clearRequestTimers();
          if (timedOut) {
            const msg = 'Request timed out. Please try again.';
            setErrorState({ message: msg });
            setLoading(false);
            failTopLoader(msg, retryCurrent, loaderToken);
            return;
          }
          if (err instanceof DOMException && err.name === 'AbortError') return;
          if (controller.signal.aborted) return;
          const msg = "Can't reach the anime service right now. Please try again.";
          setErrorState({ message: msg });
          setLoading(false);
          failTopLoader(msg, retryCurrent, loaderToken);
        }
      };

      if (debounceMs > 0) {
        debounceRef.current = window.setTimeout(() => {
          void execute();
        }, debounceMs);
      } else {
        void execute();
      }
    },
    [setCache, clearRequestTimers],
  );

  useEffect(() => {
    runFetchRef.current = runFetch;
  }, [runFetch]);

  const ensureStudiosLoaded = useCallback(async () => {
    if (studiosLoaded || studiosInFlightRef.current) return;
    studiosInFlightRef.current = true;
    setStudiosLoading(true);
    try {
      const res = await getStudiosAndCreatorsAction();
      setLazyStudios(res.studios);
      setLazyCreators(res.creators);
    } finally {
      studiosInFlightRef.current = false;
      setStudiosLoading(false);
    }
  }, [studiosLoaded]);

  const ensureAnimeLoaded = useCallback(() => {
    if (!animeLoadedRef.current) {
      animeLoadedRef.current = true;
      runFetch(values, page, seed, { debounceMs: 0, historyMode: 'none' });
    }
    if (genresList.length === 0) {
      void getAnimeGenresAndThemesAction().then((meta) => {
        if (meta.genres.length > 0) setLazyGenres(meta.genres);
        if (meta.themes.length > 0) setLazyThemes(meta.themes);
      });
    }
  }, [runFetch, values, page, seed, genresList.length]);

  // Handle browser Back / Forward
  useEffect(() => {
    const onPopState = () => {
      const parsed = parseValuesFromSearch(window.location.search);
      setActiveTab(parsed.tab);
      if (parsed.tab === 'anime') {
        animeLoadedRef.current = true;
        runFetch(parsed.vals, parsed.page, parsed.seed, {
          debounceMs: 0,
          historyMode: 'none',
        });
        if (genresList.length === 0) {
          void getAnimeGenresAndThemesAction().then((meta) => {
            if (meta.genres.length > 0) setLazyGenres(meta.genres);
            if (meta.themes.length > 0) setLazyThemes(meta.themes);
          });
        }
      } else {
        clearRequestTimers();
        abortRef.current?.abort();
        setLoading(false);
        doneTopLoader('discover');
        void ensureStudiosLoaded();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      clearRequestTimers();
      abortRef.current?.abort();
      doneTopLoader('discover');
    };
  }, [runFetch, clearRequestTimers, ensureStudiosLoaded, genresList.length]);

  const handleTabChange = (nextTab: ExploreTabKey) => {
    if (nextTab === activeTab) {
      doneTopLoader('discover-tab');
      return;
    }
    pulseTopLoader('discover-tab');
    setActiveTab(nextTab);
    const sp = buildQueryParams(values, page, seed, nextTab);
    const qs = sp.toString();
    window.history.pushState(null, '', qs ? `/explore?${qs}` : '/explore');

    if (nextTab === 'anime') {
      ensureAnimeLoaded();
    } else {
      void ensureStudiosLoaded();
    }
  };

  const isShuffle = computeIsShuffle(values);

  const normalizeOrderForNext = (nextVals: DiscoverFilterValues): DiscoverFilterValues => {
    const nextIsShuffle = computeIsShuffle(nextVals);
    if (nextIsShuffle) {
      return { ...nextVals, order_by: 'shuffle' };
    }
    if (!nextVals.order_by || nextVals.order_by === 'shuffle') {
      return { ...nextVals, order_by: nextVals.q.trim() ? 'relevance' : 'popularity' };
    }
    return nextVals;
  };

  const handleFilterChange = (key: keyof DiscoverFilterValues, value: string) => {
    const updated = normalizeOrderForNext({ ...values, [key]: value });
    const nextSeed = computeIsShuffle(updated) ? (seed || makeSeed()) : undefined;
    runFetch(updated, 1, nextSeed, { debounceMs: 300 });
  };

  const handleApplyGenresAndThemes = (nextGenres: string, nextTags: string) => {
    const updated = normalizeOrderForNext({
      ...values,
      genres: nextGenres,
      tags: nextTags,
    });
    const nextSeed = computeIsShuffle(updated) ? (seed || makeSeed()) : undefined;
    runFetch(updated, 1, nextSeed, { debounceMs: 300 });
  };

  const handleReset = () => {
    const cleared: DiscoverFilterValues = {
      q: values.q,
      genres: '',
      tags: '',
      year: '',
      season: '',
      type: '',
      status: '',
      min_score: '',
      order_by: values.q.trim() ? 'relevance' : 'shuffle',
    };
    const nextSeed = computeIsShuffle(cleared) ? (seed || makeSeed()) : undefined;
    runFetch(cleared, 1, nextSeed, { debounceMs: 0 });
  };

  const handleShuffle = () => {
    const freshSeed = makeSeed();
    const nextVals: DiscoverFilterValues = {
      q: '',
      genres: '',
      tags: '',
      year: '',
      season: '',
      type: '',
      status: '',
      min_score: '',
      order_by: 'shuffle',
    };
    runFetch(nextVals, 1, freshSeed, { debounceMs: 0 });
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage === page) return;
    runFetch(values, nextPage, seed, { debounceMs: 0 });
    window.scrollTo({ top: 0, behavior: getPreferredScrollBehavior() });
  };

  const clearQuery = () => {
    const updated = normalizeOrderForNext({ ...values, q: '' });
    if (updated.order_by === 'relevance') {
      updated.order_by = computeIsShuffle(updated) ? 'shuffle' : 'popularity';
    }
    const nextSeed = computeIsShuffle(updated) ? (seed || makeSeed()) : undefined;
    runFetch(updated, 1, nextSeed, { debounceMs: 0 });
  };

  return (
    <div className="space-y-6">
      <div className="theme-anime space-y-[18px]">
        <DiscoverHero
          q={values.q}
          activeTab={activeTab}
          isShuffle={isShuffle}
          mode={result.mode}
          currentPage={result.currentPage}
          totalCount={result.totalCount}
          itemCount={result.items.length}
          loading={loading}
          onClearQuery={clearQuery}
        />

        {/* Explore Tabs: Anime / Studios / Creators */}
        <div
          role="tablist"
          aria-label="Explore sections"
          className="no-scrollbar flex items-center gap-2.5 overflow-x-auto px-0.5 py-1"
        >
          {(
            [
              { key: 'anime', label: 'Anime' },
              { key: 'studios', label: 'Studios' },
              { key: 'creators', label: 'Creators' },
            ] as const
          ).map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleTabChange(t.key)}
                className={cn(
                  'shrink-0 rounded-xl border px-[18px] py-[11px] text-[0.9rem] font-medium transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c3aed] motion-reduce:transition-none',
                  active
                    ? 'border-transparent bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-white shadow-[0_6px_22px_rgba(192,38,211,0.45)] motion-reduce:shadow-none'
                    : 'border-[var(--ax-line)] bg-[var(--ax-card)] text-[#b9b5d6] hover:border-[var(--ax-violet)] hover:text-[var(--ax-text)]',
                )}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {activeTab === 'anime' && (
          <FilterPanel
            values={values}
            genres={genresList}
            themes={themesList}
            isShuffle={isShuffle}
            onApplyFilter={handleFilterChange}
            onApplyGenresAndThemes={handleApplyGenresAndThemes}
            onReset={handleReset}
            onShuffle={handleShuffle}
          />
        )}
      </div>

      {activeTab === 'studios' || activeTab === 'creators' ? (
        studiosLoading && !studiosLoaded ? (
          <div aria-busy="true" aria-label={`Loading ${activeTab}`} className="space-y-5">
            <div className="h-12 w-full animate-pulse rounded-2xl border border-purple-400/15 bg-[#110D1E]" />
            <div className="flex flex-col gap-6 lg:flex-row">
              <div className="h-80 w-full shrink-0 animate-pulse rounded-3xl border border-purple-400/15 bg-[#110D1E] lg:w-[300px] xl:w-[320px]" />
              <div className="flex-1 space-y-5">
                <div className="h-56 w-full animate-pulse rounded-3xl border border-purple-400/15 bg-[#110D1E]" />
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="h-24 animate-pulse rounded-2xl border border-purple-400/15 bg-[#151026]"
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <StudiosClient
            studios={studiosData}
            creators={creatorsData}
            embeddedKind={activeTab}
            initialQuery={values.q}
          />
        )
      ) : loading ? (
        <div className="space-y-4">
          {slowLoading && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-center gap-2 rounded-xl border border-[#3a2a63] bg-[#14131c] px-4 py-2.5 text-xs font-medium text-[#e9d5ff]"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#c084fc]" aria-hidden="true" />
              <span>Still loading…</span>
            </div>
          )}
          <div
            aria-busy="true"
            aria-label="Loading anime results"
            className="grid grid-cols-2 gap-[14px] sm:grid-cols-3 lg:grid-cols-6"
          >
            {Array.from({ length: 18 }).map((_, idx) => (
              <AnimeCardSkeleton key={idx} />
            ))}
          </div>
        </div>
      ) : errorState ? (
        <ErrorState
          title={
            errorState.isRateLimit
              ? 'Too many requests'
              : "Can't reach the anime service right now"
          }
          message={errorState.message}
          onRetry={() =>
            runFetch(values, page, seed, { debounceMs: 0, historyMode: 'none' })
          }
        />
      ) : result.items.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No matches"
          message="Try adjusting your filters or clearing them to see more anime."
          actionLabel="Clear filters"
          onAction={handleReset}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-[14px] sm:grid-cols-3 lg:grid-cols-6">
            {result.items.map((anime, idx) => (
              <AnimeCard key={`${anime.id}-${idx}`} anime={anime} index={idx} compact />
            ))}
          </div>

          {!isShuffle && result.mode !== 'shuffle' && (
            <Paginator
              mode={result.mode}
              currentPage={result.currentPage}
              totalPages={result.totalPages}
              hasNextPage={result.hasNextPage}
              onPageChange={handlePageChange}
            />
          )}
        </>
      )}
    </div>
  );
}
