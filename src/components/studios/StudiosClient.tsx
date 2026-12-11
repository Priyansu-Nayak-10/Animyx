'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { StudioOrCreatorItem } from '@/lib/anilist/features';
import { PageHero } from '@/components/ui/PageHero';
import { AnimeCard } from '@/components/anime/AnimeCard';
import { cn } from '@/lib/utils';

function formatFavs(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);
}

export function StudiosClient({
  studios,
  creators,
  embeddedKind,
}: {
  studios: StudioOrCreatorItem[];
  creators: StudioOrCreatorItem[];
  embeddedKind?: 'studios' | 'creators';
}) {
  const [localKind, setLocalKind] = useState<'studios' | 'creators'>('studios');
  const kind = embeddedKind ?? localKind;
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(
    (kind === 'studios' ? studios[0]?.id : creators[0]?.id) ?? null,
  );
  const [sortBy, setSortBy] = useState<'new' | 'top'>('new');

  const pool = kind === 'studios' ? studios : creators;

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return pool;
    return pool.filter((item) => item.name.toLowerCase().includes(q));
  }, [pool, query]);

  const activeItem = useMemo(() => {
    return (
      filteredList.find((item) => item.id === selectedId) ??
      filteredList[0] ??
      pool[0] ??
      null
    );
  }, [filteredList, pool, selectedId]);

  const sortedWorks = useMemo(() => {
    if (!activeItem) return [];
    const copy = [...activeItem.works];
    copy.sort((a, b) => {
      if (sortBy === 'new') return (b.year ?? 0) - (a.year ?? 0);
      return (b.score ?? 0) - (a.score ?? 0);
    });
    return copy;
  }, [activeItem, sortBy]);

  const handleSwitchKind = (next: 'studios' | 'creators') => {
    setLocalKind(next);
    setQuery('');
    const nextPool = next === 'studios' ? studios : creators;
    setSelectedId(nextPool[0]?.id ?? null);
  };

  return (
    <div className="space-y-4">
      <div className="theme-anime">
        {!embeddedKind && (
          <PageHero
            title="Studios & Creators"
            subtitle="Find who made the anime you love"
            kanji="夢"
          />
        )}

        {/* Tabs + Search Bar */}
        <div className={cn('flex flex-wrap items-center gap-2.5 py-1.5', !embeddedKind && 'mt-4')}>
          {!embeddedKind && (
            <div role="tablist" aria-label="Studios or Creators" className="flex shrink-0 items-center gap-2.5">
              <button
                type="button"
                role="tab"
                aria-selected={kind === 'studios'}
                onClick={() => handleSwitchKind('studios')}
                className={cn(
                  'rounded-xl border px-[18px] py-[11px] text-[0.9rem] font-medium transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c3aed]',
                  kind === 'studios'
                    ? 'border-transparent bg-[image:var(--ax-brand)] text-white shadow-[0_6px_22px_rgba(192,38,211,0.45)]'
                    : 'border-[var(--ax-line)] bg-[var(--ax-card)] text-[#b9b5d6] hover:border-[var(--ax-violet)] hover:text-[var(--ax-text)]',
                )}
              >
                Studios
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={kind === 'creators'}
                onClick={() => handleSwitchKind('creators')}
                className={cn(
                  'rounded-xl border px-[18px] py-[11px] text-[0.9rem] font-medium transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c3aed]',
                  kind === 'creators'
                    ? 'border-transparent bg-[image:var(--ax-brand)] text-white shadow-[0_6px_22px_rgba(192,38,211,0.45)]'
                    : 'border-[var(--ax-line)] bg-[var(--ax-card)] text-[#b9b5d6] hover:border-[var(--ax-violet)] hover:text-[var(--ax-text)]',
                )}
              >
                Creators
              </button>
            </div>
          )}

          <label className="relative min-w-[200px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--ax-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={kind === 'studios' ? 'Search studios' : 'Search creators'}
              aria-label={kind === 'studios' ? 'Search studios' : 'Search creators'}
              className="h-[46px] w-full rounded-xl border border-[var(--ax-line)] bg-[#0d0d15] pr-3.5 pl-[42px] text-[0.9rem] text-[var(--ax-text)] placeholder:text-[#6c6890] outline-none transition-colors focus:border-[var(--ax-violet)] focus:shadow-[0_0_0_3px_rgba(124,58,237,0.28)]"
            />
          </label>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="theme-anime grid grid-cols-1 items-start gap-[22px] lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)]">
        {/* Left Ranked List */}
        <aside
          className="rounded-[22px] border border-[var(--ax-line)] px-3.5 pt-5 pb-3.5"
          style={{
            background:
              'radial-gradient(500px 200px at 10% -10%, rgba(124,58,237,.14), transparent), var(--ax-card)',
          }}
        >
          <h2 className="mx-2 mb-3 text-[1.1rem] font-semibold text-[var(--ax-text)]">
            {kind === 'studios' ? 'Most loved studios' : 'Most loved creators'}
          </h2>

          {filteredList.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--ax-muted)]">No matches</p>
          ) : (
            <div className="space-y-0.5">
              {filteredList.map((item, rankIdx) => {
                const isSelected = activeItem?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={cn(
                      'relative grid w-full grid-cols-[30px_1fr_auto] items-center gap-2 overflow-hidden rounded-[14px] px-3.5 py-[13px] text-left transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-[linear-gradient(90deg,rgba(124,58,237,0.32),rgba(124,58,237,0.06))]'
                        : 'hover:bg-[rgba(124,58,237,0.14)]',
                    )}
                  >
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2.5 bottom-2.5 left-0 w-1 rounded-r bg-[image:var(--ax-brand)] shadow-[0_0_12px_var(--ax-magenta)]"
                      />
                    )}
                    <span
                      className={cn(
                        'font-ax-display text-[1.5rem] leading-none',
                        rankIdx < 3
                          ? 'bg-[image:var(--ax-brand)] bg-clip-text text-transparent'
                          : 'text-[#6d5fb0]',
                      )}
                    >
                      {rankIdx + 1}
                    </span>
                    <b className="truncate text-[0.95rem] font-semibold text-[var(--ax-text)]">
                      {item.name}
                    </b>
                    <span className="text-[0.78rem] font-medium text-[var(--ax-accent)] tabular-nums">
                      <i className="not-italic text-[#e879f9]">♥</i> {formatFavs(item.favourites)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right Selected Studio/Creator Works */}
        <div>
          {activeItem ? (
            <>
              <div className="mb-[18px] flex flex-wrap items-end justify-between gap-3.5">
                <div>
                  <h2 className="font-ax-display ax-title-gradient m-0 text-[2.1rem] leading-none tracking-[0.04em] sm:text-[2.6rem]">
                    {activeItem.name}
                  </h2>
                  <p className="mt-1.5 text-[0.8rem] text-[var(--ax-muted)]">
                    {activeItem.subtitle}
                  </p>
                </div>

                <div className="flex gap-1.5" role="group" aria-label="Sort works">
                  <button
                    type="button"
                    aria-pressed={sortBy === 'new'}
                    onClick={() => setSortBy('new')}
                    className={cn(
                      'rounded-xl border px-[18px] py-2.5 text-[0.85rem] font-medium transition-all cursor-pointer',
                      sortBy === 'new'
                        ? 'border-transparent bg-[image:var(--ax-brand)] text-white shadow-[0_4px_16px_rgba(192,38,211,0.4)]'
                        : 'border-[var(--ax-line)] bg-[var(--ax-card)] text-[#b9b5d6] hover:border-[var(--ax-violet)]',
                    )}
                  >
                    Newest
                  </button>
                  <button
                    type="button"
                    aria-pressed={sortBy === 'top'}
                    onClick={() => setSortBy('top')}
                    className={cn(
                      'rounded-xl border px-[18px] py-2.5 text-[0.85rem] font-medium transition-all cursor-pointer',
                      sortBy === 'top'
                        ? 'border-transparent bg-[image:var(--ax-brand)] text-white shadow-[0_4px_16px_rgba(192,38,211,0.4)]'
                        : 'border-[var(--ax-line)] bg-[var(--ax-card)] text-[#b9b5d6] hover:border-[var(--ax-violet)]',
                    )}
                  >
                    Top rated
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4">
                {sortedWorks.map((anime, idx) => (
                  <AnimeCard key={anime.id} anime={anime} index={idx} compact />
                ))}
              </div>
            </>
          ) : (
            <div className="rounded-[22px] border border-[var(--ax-line)] bg-[var(--ax-card)] p-10 text-center text-sm text-[var(--ax-muted)]">
              Select a studio or creator to view their works.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
