'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Search, X } from 'lucide-react';
import type { JikanAnime } from '@/lib/jikan/types';
import { getAnimeTitle, getPosterUrl } from '@/lib/utils';

export function SearchBar({ placeholder = 'Search anime...' }: { placeholder?: string }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<JikanAnime[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/jikan/search?q=${encodeURIComponent(trimmed)}&limit=6`);
        if (!res.ok) throw new Error('Search failed');
        const json = (await res.json()) as { data?: JikanAnime[] };
        if (!cancelled) {
          setResults(json.data ?? []);
          setOpen(true);
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    setOpen(false);
    router.push(trimmed ? `/discover?q=${encodeURIComponent(trimmed)}` : '/discover');
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-md">
      <form onSubmit={handleSubmit} className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#9A9AB0]" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onFocus={() => results.length > 0 && setOpen(true)}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          aria-label="Search anime"
          className="h-11 w-full rounded-xl border border-[#2A2A38] bg-[#14141C] pr-10 pl-10 text-sm text-[#F2F2F7] placeholder:text-[#9A9AB0] transition-colors focus:border-[#A78BFA]"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              setResults([]);
            }}
            className="absolute right-1 flex min-h-9 min-w-9 items-center justify-center rounded-lg text-[#9A9AB0] hover:text-[#F2F2F7]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </form>

      {open && (
        <div
          role="listbox"
          className="absolute right-0 left-0 z-50 mt-2 overflow-hidden rounded-2xl border border-[#2A2A38] bg-[#1C1C27] p-1.5 shadow-2xl"
        >
          {loading && results.length === 0 ? (
            <div className="space-y-2 p-2">
              <div className="h-10 animate-pulse rounded-xl bg-[#14141C]" />
              <div className="h-10 animate-pulse rounded-xl bg-[#14141C]" />
            </div>
          ) : results.length === 0 ? (
            <p className="p-3 text-center text-xs text-[#9A9AB0]">No instant matches.</p>
          ) : (
            results.map((anime) => {
              const poster = getPosterUrl(anime);
              const title = getAnimeTitle(anime);
              return (
                <button
                  key={anime.mal_id}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    router.push(`/anime/${anime.mal_id}`);
                  }}
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-white/5 cursor-pointer"
                >
                  <div className="relative h-12 w-8 shrink-0 overflow-hidden rounded-lg bg-[#14141C]">
                    {poster && <Image src={poster} alt="" fill sizes="32px" className="object-cover" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[#F2F2F7]">{title}</p>
                    <p className="text-xs text-[#9A9AB0] tabular-nums">
                      {anime.type || 'TV'} {anime.score ? `• ★ ${anime.score.toFixed(1)}` : ''}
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
