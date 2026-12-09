'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowRight, Search, Star, X } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import { useAnimeSearch } from '@/hooks/useAnimeSearch';
import { cn, getAnimeTitle, getPosterUrl } from '@/lib/utils';

type DropdownItem =
  | { kind: 'anime'; anime: Anime }
  | { kind: 'seeAll'; query: string };

export function SearchBar({
  placeholder = 'Search anime...',
  enableGlobalShortcut = false,
}: {
  placeholder?: string;
  enableGlobalShortcut?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [noCorrect, setNoCorrect] = useState(false);

  const trimmed = query.trim();
  const showDropdown = open && trimmed.length >= 2;

  const { results, correctedQuery, loading, error, hasSearched } = useAnimeSearch(
    query,
    showDropdown,
    noCorrect,
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!enableGlobalShortcut) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enableGlobalShortcut]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const dropdownItems: DropdownItem[] = useMemo(() => {
    if (trimmed.length < 2) return [];
    const list: DropdownItem[] = results.slice(0, 6).map((anime) => ({ kind: 'anime', anime }));
    list.push({ kind: 'seeAll', query: trimmed });
    return list;
  }, [trimmed, results]);

  const goToDiscover = (q: string) => {
    setOpen(false);
    setActiveIndex(-1);
    router.push(`/discover?q=${encodeURIComponent(q)}`);
  };

  const navigateItem = (item: DropdownItem) => {
    setOpen(false);
    setActiveIndex(-1);
    if (item.kind === 'seeAll') {
      router.push(`/discover?q=${encodeURIComponent(item.query)}`);
    } else {
      router.push(`/anime/${item.anime.id}`);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (activeIndex >= 0 && dropdownItems[activeIndex]) {
      navigateItem(dropdownItems[activeIndex]);
      return;
    }
    if (!trimmed) return;
    goToDiscover(trimmed);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setActiveIndex(-1);
      inputRef.current?.blur();
      return;
    }
    if (!showDropdown || dropdownItems.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % dropdownItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? dropdownItems.length - 1 : prev - 1));
    }
  };

  const animeItems = dropdownItems.filter(
    (item): item is Extract<DropdownItem, { kind: 'anime' }> => item.kind === 'anime',
  );
  const seeAllItem = dropdownItems.find(
    (item): item is Extract<DropdownItem, { kind: 'seeAll' }> => item.kind === 'seeAll',
  );

  return (
    <div ref={containerRef} className="relative w-full max-w-md">
      <form
        onSubmit={handleSubmit}
        className={cn(
          'flex h-10 w-full items-center gap-2 rounded-full border border-input-border bg-input-bg px-3.5 transition-all',
          'focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/35',
        )}
      >
        <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls="header-search-listbox"
          aria-autocomplete="list"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setNoCorrect(false);
            setActiveIndex(-1);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label="Search anime"
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-text placeholder:text-muted focus:outline-none"
        />
        {query ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              setActiveIndex(-1);
              inputRef.current?.focus();
            }}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/10 hover:text-text cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : (
          enableGlobalShortcut && (
            <kbd className="hidden shrink-0 items-center rounded-md border border-border bg-elevated px-1.5 py-0.5 text-[10px] font-medium text-muted sm:inline-flex">
              Ctrl K
            </kbd>
          )
        )}
      </form>

      {showDropdown && (
        <div
          id="header-search-listbox"
          role="listbox"
          className="absolute top-full right-0 left-0 z-50 mt-2 flex max-h-[70vh] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
        >
          <div className="overflow-y-auto p-1.5">
            {loading ? (
              <div className="space-y-1.5 p-1.5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-14 animate-pulse rounded-xl bg-elevated" />
                ))}
              </div>
            ) : error ? (
              <div className="px-3 py-6 text-center text-xs text-muted">{error}</div>
            ) : hasSearched && animeItems.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-muted">
                No released anime found for &ldquo;{trimmed}&rdquo;.
              </div>
            ) : (
              <div className="space-y-1">
                {correctedQuery && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-elevated/70 px-3 py-1.5 text-[11px] text-muted">
                    <span>
                      Showing results for{' '}
                      <strong className="font-semibold text-text">{correctedQuery}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setNoCorrect(true)}
                      className="font-medium text-accent hover:underline cursor-pointer"
                    >
                      Search &ldquo;{trimmed}&rdquo; instead
                    </button>
                  </div>
                )}

                {animeItems.map((item, idx) => {
                  const isSelected = idx === activeIndex;
                  const poster = getPosterUrl(item.anime);
                  const title = getAnimeTitle(item.anime);
                  const meta = [
                    item.anime.format || 'TV',
                    item.anime.year ? String(item.anime.year) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <button
                      key={item.anime.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => navigateItem(item)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors cursor-pointer',
                        isSelected ? 'bg-accent-tint text-text' : 'hover:bg-white/[0.05]',
                      )}
                    >
                      <div className="relative h-12 w-9 shrink-0 overflow-hidden rounded-lg bg-elevated">
                        {poster && (
                          <Image src={poster} alt="" fill sizes="36px" unoptimized className="object-cover" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-text">{title}</p>
                        <p className="text-xs text-muted tabular-nums">{meta}</p>
                      </div>
                      {typeof item.anime.score === 'number' && item.anime.score > 0 && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-elevated px-2 py-0.5 text-[11px] font-semibold text-text tabular-nums">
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

          {seeAllItem && (
            <button
              type="button"
              role="option"
              aria-selected={activeIndex === animeItems.length}
              onMouseEnter={() => setActiveIndex(animeItems.length)}
              onClick={() => navigateItem(seeAllItem)}
              className={cn(
                'sticky bottom-0 flex w-full items-center justify-between border-t border-border bg-elevated/95 px-3.5 py-2.5 text-left text-xs font-semibold text-accent backdrop-blur-sm transition-colors cursor-pointer',
                activeIndex === animeItems.length ? 'bg-accent-tint' : 'hover:bg-white/[0.06]',
              )}
            >
              <span className="truncate">
                See all results for &ldquo;{seeAllItem.query}&rdquo;
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
