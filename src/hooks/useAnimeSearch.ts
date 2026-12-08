'use client';

import { useEffect, useState } from 'react';
import type { Anime } from '@/lib/anilist/types';

const searchMemoryCache = new Map<string, Anime[]>();

export function useAnimeSearch(query: string, enabled = true) {
  const [results, setResults] = useState<Anime[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      setError(null);
      setHasSearched(false);
      return;
    }

    const cacheKey = trimmed.toLowerCase();
    const cached = searchMemoryCache.get(cacheKey);
    if (cached) {
      setResults(cached);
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
          `/api/search?q=${encodeURIComponent(trimmed)}&limit=8`,
          { signal: controller.signal },
        );
        const json = (await res.json()) as { data?: Anime[]; error?: string };
        if (!res.ok) {
          throw new Error(json.error || 'Search temporarily unavailable.');
        }
        const list = (json.data ?? []).slice(0, 8);
        searchMemoryCache.set(cacheKey, list);
        setResults(list);
        setHasSearched(true);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setResults([]);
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
  }, [query, enabled]);

  return { results, loading, error, hasSearched };
}
