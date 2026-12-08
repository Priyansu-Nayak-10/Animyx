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
  const [results, setResults] = useState<Anime[]>([]);
  const [correctedQuery, setCorrectedQuery] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setCorrectedQuery(null);
      setLoading(false);
      setError(null);
      setHasSearched(false);
      return;
    }

    const cacheKey = `${trimmed.toLowerCase()}|${noCorrect ? '1' : '0'}`;
    const cached = searchMemoryCache.get(cacheKey);
    if (cached) {
      searchMemoryCache.delete(cacheKey);
      searchMemoryCache.set(cacheKey, cached);
      setResults(cached.data);
      setCorrectedQuery(cached.correctedQuery);
      setLoading(false);
      setError(null);
      setHasSearched(true);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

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
        setSearchCache(cacheKey, { data: list, correctedQuery: corr });
        setResults(list);
        setCorrectedQuery(corr);
        setHasSearched(true);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setResults([]);
        setCorrectedQuery(null);
        setHasSearched(true);
        setError(err instanceof Error ? err.message : 'Search temporarily unavailable.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, enabled, noCorrect]);

  return { results, correctedQuery, loading, error, hasSearched };
}
