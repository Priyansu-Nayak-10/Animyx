'use client';

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Search, X } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import { getAnimeTitle, getPosterUrl, cn } from '@/lib/utils';

export function SearchBar({
  placeholder = 'Search anime...',
  enableGlobalShortcut = false,
}: {
  placeholder?: string;
  enableGlobalShortcut?: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Anime[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    if (!enableGlobalShortcut) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      } else if (e.key === 'Escape') {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enableGlobalShortcut]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setActiveIndex(-1);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/anilist/search?q=${encodeURIComponent(trimmed)}&limit=6`);
        if (!res.ok) throw new Error('Search failed');
        const json = (await res.json()) as { data?: Anime[] };
        if (!cancelled) {
          setResults(json.data ?? []);
          setActiveIndex(-1);
          setOpen(true);
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (activeIndex >= 0 && results[activeIndex]) {
      setOpen(false);
      router.push(`/anime/${results[activeIndex].id}`);
      return;
    }
    const trimmed = query.trim();
    setOpen(false);
    router.push(trimmed ? `/discover?q=${encodeURIComponent(trimmed)}` : '/discover');
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open || results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-md">
      <form onSubmit={handleSubmit} className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-muted" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          value={query}
          onFocus={() => results.length > 0 && setOpen(true)}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label="Search anime"
          aria-expanded={open}
          aria-controls="quick-search-listbox"
          aria-autocomplete="list"
          className="h-11 w-full rounded-xl border border-border bg-surface pr-20 pl-10 text-sm text-text placeholder:text-muted transition-colors focus:border-accent focus:outline-none"
        />
        {query ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              setResults([]);
              setActiveIndex(-1);
            }}
            className="absolute right-2 flex min-h-9 min-w-9 items-center justify-center rounded-lg text-muted hover:text-text"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <kbd className="pointer-events-none absolute right-3 hidden items-center gap-1 rounded-md border border-border bg-elevated px-1.5 py-0.5 text-[10px] font-medium text-muted sm:inline-flex">
            Ctrl K
          </kbd>
        )}
      </form>

      {open && (
        <div
          id="quick-search-listbox"
          role="listbox"
          className="absolute right-0 left-0 z-50 mt-2 overflow-hidden rounded-2xl border border-border bg-elevated p-1.5 shadow-2xl"
        >
          {loading && results.length === 0 ? (
            <div className="space-y-2 p-2">
              <div className="h-10 animate-pulse rounded-xl bg-surface" />
              <div className="h-10 animate-pulse rounded-xl bg-surface" />
            </div>
          ) : results.length === 0 ? (
            <p className="p-3 text-center text-xs text-muted">
              {query.trim().length < 2 ? 'Type at least 2 characters to search...' : 'No instant matches.'}
            </p>
          ) : (
            results.map((anime, idx) => {
              const poster = getPosterUrl(anime);
              const title = getAnimeTitle(anime);
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={anime.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    setOpen(false);
                    router.push(`/anime/${anime.id}`);
                  }}
                  className={cn(
                    'flex min-h-11 w-full items-center gap-3 rounded-xl p-2 text-left transition-colors cursor-pointer',
                    isSelected ? 'bg-accent/20 text-text' : 'hover:bg-white/5',
                  )}
                >
                  <div className="relative h-12 w-8 shrink-0 overflow-hidden rounded-lg bg-surface">
                    {poster && <Image src={poster} alt="" fill sizes="32px" className="object-cover" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-text">{title}</p>
                    <p className="text-xs text-muted tabular-nums">
                      {anime.format || 'TV'} {anime.score ? `• ★ ${anime.score.toFixed(1)}` : ''}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
