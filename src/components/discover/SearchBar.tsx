'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Search, Star, X } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import { cn, getAnimeTitle, getPosterUrl } from '@/lib/utils';

export function SearchBar({
  placeholder = 'Search anime...',
  enableGlobalShortcut = false,
}: {
  placeholder?: string;
  enableGlobalShortcut?: boolean;
}) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Anime[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setActiveIndex(-1);
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, []);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    if (!enableGlobalShortcut) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enableGlobalShortcut]);

  // Focus input on open + trap Tab focus inside dialog
  useEffect(() => {
    if (!modalOpen) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 10);

    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'input, button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [modalOpen, closeModal]);

  // Debounced search (300ms), never fires for < 2 chars
  useEffect(() => {
    if (!modalOpen) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setHasSearched(false);
      setLoading(false);
      setActiveIndex(-1);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/anilist/search?q=${encodeURIComponent(trimmed)}&limit=8`);
        if (!res.ok) throw new Error('Search failed');
        const json = (await res.json()) as { data?: Anime[] };
        if (!cancelled) {
          setResults(json.data ?? []);
          setHasSearched(true);
          setActiveIndex((json.data?.length ?? 0) > 0 ? 0 : -1);
        }
      } catch {
        if (!cancelled) {
          setResults([]);
          setHasSearched(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, modalOpen]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (activeIndex >= 0 && results[activeIndex]) {
      closeModal();
      router.push(`/anime/${results[activeIndex].id}`);
      return;
    }
    const trimmed = query.trim();
    if (!trimmed) return;
    closeModal();
    router.push(`/discover?q=${encodeURIComponent(trimmed)}`);
  };

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
    }
  };

  const trimmed = query.trim();

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setModalOpen(true)}
        aria-label="Open quick search"
        className="flex h-11 w-full max-w-md items-center justify-between gap-3 rounded-xl border border-border bg-surface px-3.5 text-sm text-muted transition-colors hover:border-accent/50 hover:text-text cursor-pointer"
      >
        <span className="flex items-center gap-2.5 truncate">
          <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{placeholder}</span>
        </span>
        <kbd className="hidden shrink-0 items-center rounded-md border border-border bg-elevated px-1.5 py-0.5 text-[10px] font-medium text-muted sm:inline-flex">
          Ctrl K
        </kbd>
      </button>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-4 pt-16 backdrop-blur-sm sm:pt-24"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Quick search anime"
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl"
          >
            <form onSubmit={handleSubmit} className="flex items-center border-b border-border px-4">
              <Search className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                role="combobox"
                aria-expanded={results.length > 0}
                aria-controls="command-search-listbox"
                aria-autocomplete="list"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Search anime by title..."
                aria-label="Search anime by title"
                className="h-14 flex-1 bg-transparent px-3 text-sm text-text placeholder:text-muted focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search query"
                  onClick={() => {
                    setQuery('');
                    setResults([]);
                    setHasSearched(false);
                    inputRef.current?.focus();
                  }}
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-muted hover:text-text cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                aria-label="Close search"
                onClick={closeModal}
                className="ml-1 flex min-h-11 items-center rounded-xl border border-border bg-elevated px-2.5 text-[11px] font-medium text-muted hover:text-text cursor-pointer"
              >
                Esc
              </button>
            </form>

            <div id="command-search-listbox" role="listbox" className="max-h-[60vh] overflow-y-auto p-2">
              {trimmed.length < 2 ? (
                <div className="py-10 text-center text-sm text-muted">
                  Start typing to search (minimum 2 characters)
                </div>
              ) : loading ? (
                <div className="space-y-2 p-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-14 animate-pulse rounded-xl bg-elevated" />
                  ))}
                </div>
              ) : hasSearched && results.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted">
                  No anime found for &ldquo;{trimmed}&rdquo;.
                </div>
              ) : (
                <div className="space-y-1">
                  {results.map((anime, idx) => {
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
                          closeModal();
                          router.push(`/anime/${anime.id}`);
                        }}
                        className={cn(
                          'flex min-h-14 w-full items-center gap-3 rounded-xl p-2 text-left transition-colors cursor-pointer',
                          isSelected ? 'bg-accent/20 text-text' : 'hover:bg-white/5',
                        )}
                      >
                        <div className="relative h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-elevated">
                          {poster && (
                            <Image src={poster} alt="" fill sizes="40px" className="object-cover" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-text">{title}</p>
                          <p className="text-xs text-muted tabular-nums">
                            {[anime.format || 'TV', anime.year ? String(anime.year) : null]
                              .filter(Boolean)
                              .join(' • ')}
                          </p>
                        </div>
                        {typeof anime.score === 'number' && anime.score > 0 && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-elevated px-2.5 py-1 text-xs font-semibold text-text tabular-nums">
                            <Star
                              className="h-3 w-3 fill-status-plan text-status-plan"
                              aria-hidden="true"
                            />
                            {anime.score.toFixed(1)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
