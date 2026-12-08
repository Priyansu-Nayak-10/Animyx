'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface DiscoverFilterValues {
  q: string;
  genres: string;
  year: string;
  season: string;
  type: string;
  status: string;
  min_score: string;
  order_by: string;
}

type FilterKey = 'genres' | 'year' | 'season' | 'type' | 'status' | 'min_score' | 'order_by';

interface FilterPanelProps {
  values: DiscoverFilterValues;
  genres: string[];
  onApplyFilter: (key: FilterKey, value: string) => void;
  onReset: () => void;
}

const SEASONS = [
  { value: 'winter', label: 'Winter' },
  { value: 'spring', label: 'Spring' },
  { value: 'summer', label: 'Summer' },
  { value: 'fall', label: 'Fall' },
];

const FORMATS = [
  { value: 'tv', label: 'TV' },
  { value: 'movie', label: 'Movie' },
  { value: 'ova', label: 'OVA' },
  { value: 'ona', label: 'ONA' },
  { value: 'special', label: 'Special' },
];

const STATUSES = [
  { value: 'airing', label: 'Airing' },
  { value: 'complete', label: 'Finished' },
  { value: 'upcoming', label: 'Upcoming' },
];

const SCORES = [
  { value: '8', label: '8.0+' },
  { value: '7', label: '7.0+' },
  { value: '6', label: '6.0+' },
  { value: '5', label: '5.0+' },
];

const SORTS = [
  { value: 'shuffle', label: 'Shuffle' },
  { value: 'members', label: 'Popularity' },
  { value: 'trending', label: 'Trending' },
  { value: 'score', label: 'Score' },
  { value: 'start_date', label: 'Newest' },
  { value: 'title', label: 'Title (A–Z)' },
];

export function FilterPanel({ values, genres, onApplyFilter, onReset }: FilterPanelProps) {
  const [openKey, setOpenKey] = useState<FilterKey | null>(null);
  const [draftGenres, setDraftGenres] = useState<string[]>([]);
  const [draftValue, setDraftValue] = useState<string>('');
  const barRef = useRef<HTMLDivElement>(null);

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 30 }, (_, i) => String(currentYear + 1 - i));

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (!barRef.current?.contains(e.target as Node)) {
        setOpenKey(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenKey(null);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const openPopover = (key: FilterKey) => {
    if (openKey === key) {
      setOpenKey(null);
      return;
    }
    if (key === 'genres') {
      setDraftGenres(
        values.genres
          .split(',')
          .map((g) => g.trim())
          .filter(Boolean),
      );
    } else {
      setDraftValue(values[key]);
    }
    setOpenKey(key);
  };

  const toggleDraftGenre = (genre: string) => {
    setDraftGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre],
    );
  };

  const applyCurrent = () => {
    if (!openKey) return;
    if (openKey === 'genres') {
      onApplyFilter('genres', draftGenres.join(','));
    } else {
      onApplyFilter(openKey, draftValue);
    }
    setOpenKey(null);
  };

  const clearCurrent = () => {
    if (!openKey) return;
    if (openKey === 'genres') {
      setDraftGenres([]);
      onApplyFilter('genres', '');
    } else if (openKey === 'order_by') {
      setDraftValue('members');
      onApplyFilter('order_by', 'members');
    } else {
      setDraftValue('');
      onApplyFilter(openKey, '');
    }
    setOpenKey(null);
  };

  const selectedGenres = values.genres
    .split(',')
    .map((g) => g.trim())
    .filter(Boolean);

  const activeChips: Array<{ key: FilterKey; label: string; removeValue?: string }> = [];
  for (const g of selectedGenres) {
    activeChips.push({ key: 'genres', label: `Genre: ${g}`, removeValue: g });
  }
  if (values.year) activeChips.push({ key: 'year', label: `Year: ${values.year}` });
  if (values.season) activeChips.push({ key: 'season', label: `Season: ${values.season}` });
  if (values.type) activeChips.push({ key: 'type', label: `Format: ${values.type.toUpperCase()}` });
  if (values.status) {
    const lbl = STATUSES.find((s) => s.value === values.status)?.label ?? values.status;
    activeChips.push({ key: 'status', label: `Status: ${lbl}` });
  }
  if (values.min_score) activeChips.push({ key: 'min_score', label: `Score: ${values.min_score}.0+` });

  const filterButtons: Array<{ key: FilterKey; label: string; activeCount?: number; summary?: string }> = [
    { key: 'genres', label: 'Genre', activeCount: selectedGenres.length },
    { key: 'year', label: 'Year', summary: values.year || undefined },
    {
      key: 'season',
      label: 'Season',
      summary: SEASONS.find((s) => s.value === values.season)?.label,
    },
    {
      key: 'type',
      label: 'Format',
      summary: FORMATS.find((f) => f.value === values.type)?.label,
    },
    {
      key: 'status',
      label: 'Status',
      summary: STATUSES.find((s) => s.value === values.status)?.label,
    },
    {
      key: 'min_score',
      label: 'Score',
      summary: values.min_score ? `${values.min_score}.0+` : undefined,
    },
    {
      key: 'order_by',
      label: 'Sort',
      summary: SORTS.find((s) => s.value === (values.order_by || 'shuffle'))?.label,
    },
  ];

  const getOptionsForKey = (key: Exclude<FilterKey, 'genres'>) => {
    switch (key) {
      case 'year':
        return years.map((y) => ({ value: y, label: y }));
      case 'season':
        return SEASONS;
      case 'type':
        return FORMATS;
      case 'status':
        return STATUSES;
      case 'min_score':
        return SCORES;
      case 'order_by':
        return SORTS;
    }
  };

  return (
    <div ref={barRef} className="space-y-3">
      {/* Horizontal Filter Bar (Sort pill pushed right) */}
      <div className="flex flex-wrap items-center gap-2">
        {filterButtons.map((btn) => {
          const isOpen = openKey === btn.key;
          const isActive =
            Boolean(btn.activeCount && btn.activeCount > 0) ||
            (btn.key !== 'order_by' && Boolean(btn.summary));

          return (
            <div key={btn.key} className={cn('relative', btn.key === 'order_by' && 'sm:ml-auto')}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => openPopover(btn.key)}
                className={cn(
                  'inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-xs font-medium transition-colors cursor-pointer',
                  isOpen || isActive
                    ? 'border-accent/60 bg-accent-tint text-accent'
                    : 'border-border bg-card text-muted hover:text-text',
                )}
              >
                <span>
                  {btn.label}
                  {btn.summary ? `: ${btn.summary}` : ''}
                  {btn.activeCount ? ` (${btn.activeCount})` : ''}
                </span>
                <ChevronDown
                  className={cn('h-3.5 w-3.5 transition-transform', isOpen && 'rotate-180')}
                  aria-hidden="true"
                />
              </button>

              {isOpen && (
                <>
                  {/* Mobile Backdrop */}
                  <div
                    className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs md:hidden"
                    onClick={() => setOpenKey(null)}
                  />
                  <div
                    role="dialog"
                    aria-label={`Filter by ${btn.label}`}
                    className={cn(
                      'fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border border-border bg-elevated p-4 shadow-2xl',
                      'md:absolute md:inset-x-auto md:bottom-auto md:left-0 md:mt-2 md:rounded-2xl',
                      btn.key === 'genres' ? 'md:w-[420px]' : 'md:w-64',
                    )}
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <span className="font-heading text-sm font-semibold text-text">
                        {btn.label}
                      </span>
                      <button
                        type="button"
                        aria-label="Close filter popover"
                        onClick={() => setOpenKey(null)}
                        className="flex min-h-9 min-w-9 items-center justify-center rounded-lg text-muted hover:text-text md:hidden"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {btn.key === 'genres' ? (
                      <div className="grid max-h-64 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
                        {genres.map((g) => {
                          const checked = draftGenres.includes(g);
                          return (
                            <button
                              key={g}
                              type="button"
                              aria-pressed={checked}
                              onClick={() => toggleDraftGenre(g)}
                              className={cn(
                                'flex min-h-10 items-center justify-between gap-1.5 rounded-xl border px-2.5 text-left text-xs transition-colors cursor-pointer',
                                checked
                                  ? 'border-accent bg-accent/20 font-medium text-text'
                                  : 'border-border bg-surface text-muted hover:text-text',
                              )}
                            >
                              <span className="truncate">{g}</span>
                              {checked && <Check className="h-3.5 w-3.5 shrink-0 text-accent" />}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
                        {getOptionsForKey(btn.key).map((opt) => {
                          const selected = draftValue === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setDraftValue(opt.value)}
                              className={cn(
                                'flex min-h-10 w-full items-center justify-between rounded-xl px-3 text-left text-xs transition-colors cursor-pointer',
                                selected
                                  ? 'bg-accent/20 font-semibold text-text'
                                  : 'text-muted hover:bg-white/5 hover:text-text',
                              )}
                            >
                              <span>{opt.label}</span>
                              {selected && <Check className="h-3.5 w-3.5 text-accent" />}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
                      <button
                        type="button"
                        onClick={clearCurrent}
                        className="min-h-10 rounded-xl px-3 text-xs font-medium text-muted hover:text-text cursor-pointer"
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        onClick={applyCurrent}
                        className="accent-gradient min-h-10 rounded-xl px-4 text-xs font-semibold text-white cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Active Filter Chips */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {activeChips.map((chip) => (
            <button
              key={`${chip.key}-${chip.removeValue ?? chip.label}`}
              type="button"
              onClick={() => {
                if (chip.key === 'genres' && chip.removeValue) {
                  const next = selectedGenres.filter((g) => g !== chip.removeValue);
                  onApplyFilter('genres', next.join(','));
                } else {
                  onApplyFilter(chip.key, '');
                }
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-accent/40 bg-accent/15 px-3 text-xs font-medium text-text hover:bg-accent/25 cursor-pointer"
            >
              <span>{chip.label}</span>
              <X className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            </button>
          ))}
          <button
            type="button"
            onClick={onReset}
            className="min-h-9 px-2 text-xs font-medium text-muted underline-offset-4 hover:text-text hover:underline cursor-pointer"
          >
            Clear all
          </button>
        </div>
      )}
    </div>
  );
}
