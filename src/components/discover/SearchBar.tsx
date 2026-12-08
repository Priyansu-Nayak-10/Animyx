'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Bookmark,
  CalendarDays,
  Compass,
  Home,
  ListChecks,
  Newspaper,
  Search,
  Settings,
  Star,
  User,
  X,
} from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import { useAnimeSearch } from '@/hooks/useAnimeSearch';
import { cn, getAnimeTitle, getPosterUrl } from '@/lib/utils';

const PAGE_COMMANDS = [
  { href: '/', label: 'Home', subtitle: 'Featured & seasonal overview', icon: Home },
  { href: '/discover', label: 'Discover', subtitle: 'Filter & browse anime', icon: Compass },
  { href: '/calendar', label: 'Calendar', subtitle: 'Weekly airing schedule', icon: CalendarDays },
  { href: '/news', label: 'News', subtitle: 'Latest anime headlines', icon: Newspaper },
  { href: '/library', label: 'Library', subtitle: 'Your tracked anime', icon: Bookmark },
  { href: '/lists', label: 'Lists', subtitle: 'Custom collections', icon: ListChecks },
  { href: '/profile', label: 'Profile', subtitle: 'Stats, XP & persona', icon: User },
  { href: '/settings', label: 'Settings', subtitle: 'Account, timezone & import', icon: Settings },
];

type PaletteItem =
  | { kind: 'page'; href: string; label: string; subtitle: string; icon: typeof Home }
  | { kind: 'anime'; anime: Anime }
  | { kind: 'seeAll'; query: string };

export function SearchBar({
  placeholder = 'Search anime or jump to page...',
  enableGlobalShortcut = false,
}: {
  placeholder?: string;
  enableGlobalShortcut?: boolean;
}) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [noCorrect, setNoCorrect] = useState(false);

  const { results, correctedQuery, loading, error, hasSearched } = useAnimeSearch(
    query,
    modalOpen,
    noCorrect,
  );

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

  const trimmed = query.trim();

  const paletteItems: PaletteItem[] = useMemo(() => {
    const qLower = trimmed.toLowerCase();
    const matchedPages = (
      qLower
        ? PAGE_COMMANDS.filter(
            (p) =>
              p.label.toLowerCase().includes(qLower) ||
              p.subtitle.toLowerCase().includes(qLower),
          )
        : PAGE_COMMANDS
    ).map((p) => ({ kind: 'page' as const, ...p }));

    if (trimmed.length < 2) {
      return matchedPages;
    }

    const list: PaletteItem[] = results.map((anime) => ({ kind: 'anime' as const, anime }));
    list.push({ kind: 'seeAll', query: trimmed });
    return list;
  }, [trimmed, results]);

  useEffect(() => {
    setActiveIndex(-1);
  }, [trimmed]);

  const navigateItem = (item: PaletteItem) => {
    closeModal();
    if (item.kind === 'page') {
      router.push(item.href);
    } else if (item.kind === 'seeAll') {
      router.push(`/search?q=${encodeURIComponent(item.query)}`);
    } else {
      router.push(`/anime/${item.anime.id}`);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (activeIndex >= 0 && paletteItems[activeIndex]) {
      navigateItem(paletteItems[activeIndex]);
      return;
    }
    if (!trimmed) return;
    closeModal();
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (paletteItems.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % paletteItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? paletteItems.length - 1 : prev - 1));
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setModalOpen(true)}
        aria-label="Open command search"
        className="flex h-10 w-full max-w-md items-center justify-between gap-3 rounded-[11px] border border-input-border bg-input-bg px-3.5 text-sm text-muted transition-colors hover:border-accent/50 hover:text-text cursor-pointer"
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
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 p-4 pt-16 backdrop-blur-sm sm:pt-24"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
          >
            <form onSubmit={handleSubmit} className="flex items-center border-b border-border px-4">
              <Search className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                role="combobox"
                aria-expanded={paletteItems.length > 0}
                aria-controls="command-search-listbox"
                aria-autocomplete="list"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setNoCorrect(false);
                }}
                onKeyDown={handleInputKeyDown}
                placeholder="Search any released anime or jump to a page..."
                aria-label="Search anime or jump to a page"
                className="h-14 flex-1 bg-transparent px-3 text-sm text-text placeholder:text-muted focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search query"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-muted hover:text-text cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                aria-label="Close command palette"
                onClick={closeModal}
                className="ml-1 flex min-h-10 items-center rounded-lg border border-border bg-elevated px-2.5 text-[11px] font-medium text-muted hover:text-text cursor-pointer"
              >
                Esc
              </button>
            </form>

            <div id="command-search-listbox" role="listbox" className="max-h-[60vh] overflow-y-auto p-2">
              {loading ? (
                <div className="space-y-2 p-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-14 animate-pulse rounded-xl bg-elevated" />
                  ))}
                </div>
              ) : error ? (
                <div className="py-10 text-center text-sm text-muted">{error}</div>
              ) : trimmed.length >= 2 && hasSearched && results.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted">
                  No released anime found for &ldquo;{trimmed}&rdquo;.
                </div>
              ) : (
                <div className="space-y-1">
                  {correctedQuery && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-elevated/70 px-3 py-2 text-xs text-muted">
                      <span>
                        Showing results for{' '}
                        <strong className="font-semibold text-text">{correctedQuery}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setNoCorrect(true)}
                        className="font-medium text-accent hover:underline cursor-pointer"
                      >
                        Search instead for &ldquo;{trimmed}&rdquo;
                      </button>
                    </div>
                  )}
                  {paletteItems.map((item, idx) => {
                    const isSelected = idx === activeIndex;
                    if (item.kind === 'page') {
                      const Icon = item.icon;
                      return (
                        <button
                          key={`page-${item.href}`}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => navigateItem(item)}
                          className={cn(
                            'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors cursor-pointer',
                            isSelected ? 'bg-accent-tint text-text' : 'hover:bg-white/[0.04]',
                          )}
                        >
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-elevated text-accent">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-text">{item.label}</p>
                            <p className="truncate text-xs text-muted">{item.subtitle}</p>
                          </div>
                          <span className="text-[11px] text-muted">Page</span>
                        </button>
                      );
                    }

                    if (item.kind === 'seeAll') {
                      return (
                        <button
                          key="see-all"
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => navigateItem(item)}
                          className={cn(
                            'mt-1 flex min-h-11 w-full items-center justify-between rounded-xl border-t border-border px-3 py-2.5 text-left text-xs font-semibold text-accent transition-colors cursor-pointer',
                            isSelected ? 'bg-accent-tint' : 'hover:bg-white/[0.04]',
                          )}
                        >
                          <span>See all results for &ldquo;{item.query}&rdquo;</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      );
                    }

                    const poster = getPosterUrl(item.anime);
                    const title = getAnimeTitle(item.anime);
                    return (
                      <button
                        key={`anime-${item.anime.id}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => navigateItem(item)}
                        className={cn(
                          'flex min-h-14 w-full items-center gap-3 rounded-xl p-2 text-left transition-colors cursor-pointer',
                          isSelected ? 'bg-accent-tint text-text' : 'hover:bg-white/[0.04]',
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
                            {[item.anime.format || 'TV', item.anime.year ? String(item.anime.year) : null]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        {typeof item.anime.score === 'number' && item.anime.score > 0 && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-elevated px-2.5 py-1 text-xs font-semibold text-text tabular-nums">
                            <Star
                              className="h-3 w-3 fill-status-plan text-status-plan"
                              aria-hidden="true"
                            />
                            {item.anime.score.toFixed(1)}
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
