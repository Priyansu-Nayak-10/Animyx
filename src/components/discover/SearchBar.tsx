'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2, Search, Star, X } from 'lucide-react';
import type { Anime } from '@/lib/anilist/types';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { useDubStatus } from '@/lib/dubs/useDubStatus';
import { CardStatusBadge, SubDubBadges, hasAnimeReleasedEpisode } from '@/components/ui/CardStatusBadge';
import { cn, getAnimeTitle, getPosterUrl } from '@/lib/utils';
import { startTopLoader } from '@/lib/topLoader';

function SearchSuggestionOption({
  item,
  idx,
  listboxId,
  active,
  trimmedQuery,
  onHover,
  onSelect,
}: {
  item: Anime;
  idx: number;
  listboxId: string;
  active: boolean;
  trimmedQuery: string;
  onHover: (idx: number) => void;
  onSelect: () => void;
}) {
  const { entries } = useLibrary();
  const libEntry = entries.get(item.id);
  const dubStatus = useDubStatus(item.malId);
  const hasSub = hasAnimeReleasedEpisode({
    rawStatus: item.rawStatus,
    status: item.status,
    nextEpisode: item.nextEpisode,
  });
  const hasDub = dubStatus === 'full' || dubStatus === 'partial';
  const title = getAnimeTitle(item);
  const poster = getPosterUrl(item);
  const fmt = item.format === 'TV_SHORT' ? 'TV Short' : item.format;
  const meta = [fmt, item.year ? String(item.year) : null].filter(Boolean).join(' · ');

  return (
    <Link
      id={`${listboxId}-opt-${item.id}`}
      role="option"
      aria-selected={active}
      href={`/anime/${item.id}`}
      onMouseEnter={() => onHover(idx)}
      onClick={onSelect}
      className={cn(
        'flex items-center gap-3 rounded-[12px] p-2 transition-colors',
        active ? 'bg-[#211c3a] text-white' : 'text-[#f3f0ff] hover:bg-[#1c1830]',
      )}
    >
      <div className="relative h-14 w-10 shrink-0 overflow-hidden rounded-lg border border-[#2a2640] bg-[#1a172a]">
        {poster ? (
          <Image src={poster} alt="" fill unoptimized sizes="40px" className="object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-xs font-bold text-[#c4b5fd]">
            {title.slice(0, 1).toUpperCase()}
          </span>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-sm font-semibold leading-snug">
            <HighlightedTitle text={title} query={trimmedQuery} />
          </p>
          {libEntry && <CardStatusBadge status={libEntry.status} iconOnly className="shrink-0" />}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#9d97bd]">
          {meta && <span>{meta}</span>}
          {typeof item.score === 'number' && item.score > 0 && (
            <span className="inline-flex items-center gap-1 font-medium text-[#e9d5ff] tabular-nums">
              <Star className="h-3 w-3 fill-[#fbbf24] text-[#fbbf24]" aria-hidden="true" />
              {item.score.toFixed(1)}
            </span>
          )}
          <SubDubBadges hasSub={hasSub} hasDub={hasDub} compact />
        </div>
      </div>
    </Link>
  );
}

const suggestCache = new Map<string, Anime[]>();
const DEBOUNCE_MS = 280;
const MAX_SUGGESTIONS = 8;

function splitHighlightedParts(
  text: string,
  query: string,
): { parts: string[]; exactRegex: RegExp } | null {
  const clean = query.trim();
  if (!clean) return null;

  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const words = escaped.split(/\s+/).filter((w) => w.length >= 2);
  const pattern = words.length > 1 ? `(${escaped}|${words.join('|')})` : `(${escaped})`;

  try {
    const splitRegex = new RegExp(pattern, 'gi');
    const exactRegex = new RegExp(`^${pattern}$`, 'i');
    return { parts: text.split(splitRegex), exactRegex };
  } catch {
    return null;
  }
}

function HighlightedTitle({ text, query }: { text: string; query: string }) {
  const split = splitHighlightedParts(text, query);
  if (!split) return <>{text}</>;

  return (
    <>
      {split.parts.map((part, idx) =>
        split.exactRegex.test(part) ? (
          <mark
            key={idx}
            className="rounded-[3px] bg-[#7c3aed]/35 px-0.5 text-[#f5f3ff]"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        ),
      )}
    </>
  );
}

export function SearchBar({
  placeholder = 'Search anime...',
  enableGlobalShortcut = false,
  showShortcutHint = true,
  className,
}: {
  placeholder?: string;
  enableGlobalShortcut?: boolean;
  showShortcutHint?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const listboxId = useId();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Anime[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openedPathname, setOpenedPathname] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const open = openedPathname === pathname;

  const closeDropdown = useCallback(() => {
    setOpenedPathname(null);
    setActiveIndex(-1);
  }, []);

  // Ctrl+K / Cmd+K global shortcut
  useEffect(() => {
    if (!enableGlobalShortcut) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        if (query.trim().length >= 2) {
          setOpenedPathname(pathname);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enableGlobalShortcut, pathname, query]);

  // Close on click outside
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenedPathname(null);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  // Debounced live autocomplete fetch
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      abortRef.current?.abort();
      return;
    }

    const cacheKey = trimmed.toLowerCase();
    if (suggestCache.has(cacheKey)) {
      abortRef.current?.abort();
      return;
    }

    const timer = window.setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch(
          `/api/search?mode=suggest&limit=${MAX_SUGGESTIONS}&q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
        );
        if (!res.ok) {
          throw new Error(
            res.status === 429
              ? 'Too many searches. Wait a moment.'
              : 'Could not load suggestions.',
          );
        }
        const json = (await res.json()) as { data?: Anime[] };
        const items = Array.isArray(json.data) ? json.data.slice(0, MAX_SUGGESTIONS) : [];
        suggestCache.set(cacheKey, items);
        if (!controller.signal.aborted) {
          setResults(items);
          setLoading(false);
          setError(null);
          setActiveIndex(-1);
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        if (!controller.signal.aborted) {
          setLoading(false);
          setError(err instanceof Error ? err.message : 'Search failed.');
        }
      }
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [query]);

  const handleQueryChange = (nextValue: string) => {
    setQuery(nextValue);
    const trimmed = nextValue.trim();

    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      setError(null);
      setOpenedPathname(null);
      setActiveIndex(-1);
      return;
    }

    setOpenedPathname(pathname);
    setActiveIndex(-1);
    setError(null);

    const cached = suggestCache.get(trimmed.toLowerCase());
    if (cached) {
      setResults(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
  };

  const navigateToAnime = useCallback(
    (animeId: number) => {
      closeDropdown();
      startTopLoader({ id: 'search-nav' });
      router.push(`/anime/${animeId}`);
    },
    [closeDropdown, router],
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (open && activeIndex >= 0 && results[activeIndex]) {
      navigateToAnime(results[activeIndex].id);
      return;
    }
    const trimmed = query.trim();
    if (!trimmed) return;
    closeDropdown();
    startTopLoader({ id: 'search-nav' });
    router.push(`/explore?q=${encodeURIComponent(trimmed)}`);
  };

  const handleInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeDropdown();
      return;
    }
    if (!open || results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1 < results.length ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : results.length - 1));
    }
  };

  const trimmedQuery = query.trim();
  const showDropdown = open && trimmedQuery.length >= 2;

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      <form
        onSubmit={handleSubmit}
        role="search"
        aria-label="Search anime"
        className="relative flex h-10 w-full items-center rounded-[14px] border border-[#2a2640] bg-[#1a172a] px-3 transition-colors focus-within:border-[#c4b5fd] motion-reduce:transition-none"
      >
        <Search
          className="mr-2.5 h-4 w-4 shrink-0 text-[#8f89ae]"
          strokeWidth={1.8}
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-activedescendant={
            activeIndex >= 0 && results[activeIndex]
              ? `${listboxId}-opt-${results[activeIndex].id}`
              : undefined
          }
          aria-autocomplete="list"
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          onFocus={() => {
            if (trimmedQuery.length >= 2) {
              setOpenedPathname(pathname);
            }
          }}
          onKeyDown={handleInputKeyDown}
          placeholder={placeholder}
          aria-label="Search anime"
          className="w-full min-w-0 bg-transparent text-sm text-[#f3f0ff] placeholder:text-[#8f89ae] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />

        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              handleQueryChange('');
              inputRef.current?.focus();
            }}
            className="ml-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#8f89ae] transition-colors hover:text-[#f3f0ff] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}

        {showShortcutHint && (
          <kbd className="ml-2 hidden shrink-0 rounded-md border border-[#2f2a4d] bg-[#12101a] px-1.5 py-0.5 font-sans text-[11px] font-medium text-[#9d97bd] sm:inline-block">
            Ctrl K
          </kbd>
        )}
      </form>

      {/* Autocomplete Suggestions Dropdown */}
      {showDropdown && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Anime suggestions"
          className="absolute right-0 left-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-[16px] border border-[#2f2a4d] bg-[#13131c] shadow-[0_22px_54px_rgba(0,0,0,0.72)]"
        >
          <div className="max-h-[min(420px,62dvh)] overflow-y-auto p-1.5 [scrollbar-color:#3a2a63_transparent] [scrollbar-width:thin]">
            {loading && results.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-6 text-xs text-[#a9a5c4]">
                <Loader2 className="h-4 w-4 animate-spin text-[#c084fc]" aria-hidden="true" />
                <span>Searching anime...</span>
              </div>
            ) : error ? (
              <p className="px-3 py-5 text-center text-xs text-[#fca5a5]">{error}</p>
            ) : results.length === 0 ? (
              <div className="px-3 py-5 text-center">
                <p className="text-xs font-medium text-[#f3f0ff]">
                  No anime found for &ldquo;{trimmedQuery}&rdquo;
                </p>
                <Link
                  href={`/explore?q=${encodeURIComponent(trimmedQuery)}`}
                  onClick={closeDropdown}
                  className="mt-2 inline-block text-xs font-semibold text-[#c4b5fd] hover:underline"
                >
                  Search all in Explore →
                </Link>
              </div>
            ) : (
              <>
                {results.map((item, idx) => (
                  <SearchSuggestionOption
                    key={item.id}
                    item={item}
                    idx={idx}
                    listboxId={listboxId}
                    active={idx === activeIndex}
                    trimmedQuery={trimmedQuery}
                    onHover={setActiveIndex}
                    onSelect={closeDropdown}
                  />
                ))}

                <Link
                  href={`/explore?q=${encodeURIComponent(trimmedQuery)}`}
                  onClick={closeDropdown}
                  className="mt-1 flex items-center justify-between rounded-[10px] border-t border-[#26223a] px-3 py-2 text-xs font-semibold text-[#c4b5fd] transition-colors hover:bg-[#1c1830] hover:text-white"
                >
                  <span className="truncate">
                    View all results for &ldquo;{trimmedQuery}&rdquo;
                  </span>
                  <span aria-hidden="true">→</span>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
