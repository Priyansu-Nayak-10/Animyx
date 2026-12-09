'use client';

import { useEffect, useState } from 'react';
import type { Anime } from '@/lib/anilist/types';

interface SearchCacheEntry {
  data: Anime[];
  correctedQuery: string | null;
}

const MAX_SEARCH_CACHE = 200;
const searchMemoryCache = new Map<string, SearchCacheEntry>();

function setSearchCache(key: string, value: SearchCacheEntry) {
  if (searchMemoryCache.has(key)) searchMemoryCache.delete(key);
  while (searchMemoryCache.size >= MAX_SEARCH_CACHE) {
    const oldest = searchMemoryCache.keys().next().value;
    if (oldest === undefined) break;
    searchMemoryCache.delete(oldest);
  }
  searchMemoryCache.set(key, value);
}

export function useAnimeSearch(query: string, enabled = true, noCorrect = false) {
  const [state, setState] = useState<{
    key: string;
    results: Anime[];
    correctedQuery: string | null;
    loading: boolean;
    error: string | null;
    hasSearched: boolean;
  }>({
    key: '',
    results: [],
    correctedQuery: null,
    loading: false,
    error: null,
    hasSearched: false,
  });

  const trimmed = query.trim();
  const activeKey = enabled && trimmed.length >= 2 ? `${trimmed.toLowerCase()}|${noCorrect ? '1' : '0'}` : '';

  useEffect(() => {
    if (!activeKey) return;

    const cached = searchMemoryCache.get(activeKey);
    if (cached) {
      searchMemoryCache.delete(activeKey);
      searchMemoryCache.set(activeKey, cached);
      const raf = window.requestAnimationFrame(() => {
        setState({
          key: activeKey,
          results: cached.data,
          correctedQuery: cached.correctedQuery,
          loading: false,
          error: null,
          hasSearched: true,
        });
      });
      return () => window.cancelAnimationFrame(raf);
    }

    const controller = new AbortController();
    const loadingTimer = window.setTimeout(() => {
      setState((prev) => ({ ...prev, key: activeKey, loading: true, error: null }));
    }, 0);

    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}&limit=8${noCorrect ? '&no_correct=1' : ''}`,
          { signal: controller.signal },
        );
        const json = (await res.json()) as {
          data?: Anime[];
          corrected?: boolean;
          correctedQuery?: string;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(json.error || 'Search temporarily unavailable.');
        }
        const list = (json.data ?? []).slice(0, 8);
        const corr = json.corrected && json.correctedQuery ? json.correctedQuery : null;
        setSearchCache(activeKey, { data: list, correctedQuery: corr });
        setState({
          key: activeKey,
          results: list,
          correctedQuery: corr,
          loading: false,
          error: null,
          hasSearched: true,
        });
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setState({
          key: activeKey,
          results: [],
          correctedQuery: null,
          loading: false,
          error: err instanceof Error ? err.message : 'Search temporarily unavailable.',
          hasSearched: true,
        });
      }
    }, 250);

    return () => {
      window.clearTimeout(loadingTimer);
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeKey, trimmed, noCorrect]);

  if (!activeKey || state.key !== activeKey) {
    return {
      results: [] as Anime[],
      correctedQuery: null as string | null,
      loading: Boolean(activeKey),
      error: null as string | null,
      hasSearched: false,
    };
  }

  return {
    results: state.results,
    correctedQuery: state.correctedQuery,
    loading: state.loading,
    error: state.error,
    hasSearched: state.hasSearched,
  };
}
