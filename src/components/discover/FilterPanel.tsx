'use client';

import { ChevronDown, Shuffle, X } from 'lucide-react';
import { Dropdown, type DropdownOption } from '@/components/ui/Dropdown';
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
  onShuffle?: () => void;
}

const SEASONS: DropdownOption[] = [
  { value: '', label: 'All seasons' },
  { value: 'winter', label: 'Winter' },
  { value: 'spring', label: 'Spring' },
  { value: 'summer', label: 'Summer' },
  { value: 'fall', label: 'Fall' },
];

const FORMATS: DropdownOption[] = [
  { value: '', label: 'All formats' },
  { value: 'tv', label: 'TV' },
  { value: 'movie', label: 'Movie' },
  { value: 'ova', label: 'OVA' },
  { value: 'ona', label: 'ONA' },
  { value: 'special', label: 'Special' },
];

const STATUSES: DropdownOption[] = [
  { value: '', label: 'All statuses' },
  { value: 'airing', label: 'Airing' },
  { value: 'complete', label: 'Finished' },
];

const SCORES: DropdownOption[] = [
  { value: '', label: 'Any score' },
  { value: '8', label: '8.0+' },
  { value: '7', label: '7.0+' },
  { value: '6', label: '6.0+' },
  { value: '5', label: '5.0+' },
];

const SORTS: DropdownOption[] = [
  { value: 'shuffle', label: 'Shuffle' },
  { value: 'members', label: 'Popularity' },
  { value: 'trending', label: 'Trending' },
  { value: 'score', label: 'Score' },
  { value: 'start_date', label: 'Newest' },
  { value: 'title', label: 'Title (A–Z)' },
];

export function FilterPanel({ values, genres, onApplyFilter, onReset, onShuffle }: FilterPanelProps) {
  const currentYear = new Date().getFullYear();
  const yearOptions: DropdownOption[] = [
    { value: '', label: 'All years' },
    ...Array.from({ length: 30 }, (_, i) => {
      const y = String(currentYear + 1 - i);
      return { value: y, label: y };
    }),
  ];

  const genreOptions: DropdownOption[] = genres.map((g) => ({ value: g, label: g }));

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

  const pillClass = (active: boolean) =>
    cn(
      'inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-xs font-medium transition-colors',
      active
        ? 'border-accent/60 bg-accent-tint text-accent'
        : 'border-border bg-card text-muted hover:text-text',
    );

  const singleFilters: Array<{
    key: Exclude<FilterKey, 'genres'>;
    label: string;
    options: DropdownOption[];
    summary?: string;
    align?: 'left' | 'right';
    className?: string;
  }> = [
    { key: 'year', label: 'Year', options: yearOptions, summary: values.year || undefined },
    {
      key: 'season',
      label: 'Season',
      options: SEASONS,
      summary: values.season ? SEASONS.find((s) => s.value === values.season)?.label : undefined,
    },
    {
      key: 'type',
      label: 'Format',
      options: FORMATS,
      summary: values.type ? FORMATS.find((f) => f.value === values.type)?.label : undefined,
    },
    {
      key: 'status',
      label: 'Status',
      options: STATUSES,
      summary: values.status ? STATUSES.find((s) => s.value === values.status)?.label : undefined,
    },
    {
      key: 'min_score',
      label: 'Min Score',
      options: SCORES,
      summary: values.min_score ? `${values.min_score}.0+` : undefined,
    },
    {
      key: 'order_by',
      label: 'Sort',
      options: SORTS,
      summary: SORTS.find((s) => s.value === (values.order_by || 'shuffle'))?.label,
      align: 'right',
      className: 'sm:ml-auto',
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Dropdown
          multiple
          options={genreOptions}
          values={selectedGenres}
          onChangeValues={(next) => onApplyFilter('genres', next.join(','))}
          ariaLabel="Filter by Genre"
          searchPlaceholder="Search genres..."
          triggerClassName={pillClass(selectedGenres.length > 0)}
          renderTrigger={({ open, selectedCount }) => (
            <>
              <span>Genre{selectedCount > 0 ? ` (${selectedCount})` : ''}</span>
              <ChevronDown
                className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')}
                aria-hidden="true"
              />
            </>
          )}
        />

        {singleFilters.map((f) => {
          const isActive = f.key !== 'order_by' && Boolean(f.summary);
          return (
            <div key={f.key} className={f.className}>
              <Dropdown
                options={f.options}
                value={f.key === 'order_by' ? values.order_by || 'shuffle' : values[f.key]}
                onChange={(val) => onApplyFilter(f.key, val)}
                ariaLabel={`Filter by ${f.label}`}
                searchPlaceholder={`Search ${f.label.toLowerCase()}...`}
                align={f.align}
                triggerClassName={pillClass(isActive)}
                renderTrigger={({ open }) => (
                  <>
                    <span>
                      {f.label}
                      {f.summary ? `: ${f.summary}` : ''}
                    </span>
                    <ChevronDown
                      className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')}
                      aria-hidden="true"
                    />
                  </>
                )}
              />
            </div>
          );
        })}

        {onShuffle && (
          <button
            type="button"
            onClick={onShuffle}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-medium text-text transition-colors hover:border-accent/60 hover:text-accent cursor-pointer"
          >
            <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Shuffle</span>
          </button>
        )}
      </div>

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
