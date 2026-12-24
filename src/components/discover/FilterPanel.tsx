'use client';

import { useState } from 'react';
import { ChevronDown, Shuffle, X } from 'lucide-react';
import { Dropdown, type DropdownOption } from '@/components/ui/Dropdown';
import { cn } from '@/lib/utils';

export interface DiscoverFilterValues {
  q: string;
  genres: string;
  tags: string;
  year: string;
  season: string;
  type: string;
  status: string;
  min_score: string;
  order_by: string;
}

type FilterKey =
  | 'genres'
  | 'tags'
  | 'year'
  | 'season'
  | 'type'
  | 'status'
  | 'min_score'
  | 'order_by';

interface FilterPanelProps {
  values: DiscoverFilterValues;
  genres: string[];
  themes: string[];
  isShuffle: boolean;
  onApplyFilter: (key: FilterKey, value: string) => void;
  onApplyGenresAndThemes: (genres: string, tags: string) => void;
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

const BASE_SORTS: DropdownOption[] = [
  { value: 'popularity', label: 'Popularity' },
  { value: 'score', label: 'Score' },
  { value: 'start_date', label: 'Newest' },
];

export function FilterPanel({
  values,
  genres,
  themes,
  isShuffle,
  onApplyFilter,
  onApplyGenresAndThemes,
  onReset,
  onShuffle,
}: FilterPanelProps) {
  const [spinDeg, setSpinDeg] = useState(0);

  const currentYear = new Date().getFullYear();
  const yearOptions: DropdownOption[] = [
    { value: '', label: 'All years' },
    ...Array.from({ length: 30 }, (_, i) => {
      const y = String(currentYear + 1 - i);
      return { value: y, label: y };
    }),
  ];

  const genreAndThemeOptions: DropdownOption[] = [
    ...genres.map((g) => ({ value: `genre:${g}`, label: g, group: 'Genres' })),
    ...themes.map((t) => ({ value: `theme:${t}`, label: t, group: 'Themes' })),
  ];

  const selectedGenres = values.genres
    .split(',')
    .map((g) => g.trim())
    .filter(Boolean);

  const selectedTags = values.tags
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  const selectedCombined = [
    ...selectedGenres.map((g) => `genre:${g}`),
    ...selectedTags.map((t) => `theme:${t}`),
  ];

  const hasQuery = Boolean(values.q.trim());

  const sortOptions: DropdownOption[] = isShuffle
    ? [{ value: 'shuffle', label: 'Shuffle' }, ...BASE_SORTS]
    : hasQuery
      ? [{ value: 'relevance', label: 'Relevance' }, ...BASE_SORTS]
      : BASE_SORTS;

  const activeSortValue = isShuffle
    ? 'shuffle'
    : values.order_by && values.order_by !== 'shuffle'
      ? values.order_by
      : hasQuery
        ? 'relevance'
        : 'popularity';

  const sortSummary =
    sortOptions.find((s) => s.value === activeSortValue)?.label ??
    (hasQuery ? 'Relevance' : 'Popularity');

  const activeChips: Array<{ key: FilterKey; label: string; removeValue?: string }> = [];
  for (const g of selectedGenres) {
    activeChips.push({ key: 'genres', label: `Genre: ${g}`, removeValue: g });
  }
  for (const t of selectedTags) {
    activeChips.push({ key: 'tags', label: `Theme: ${t}`, removeValue: t });
  }
  if (values.year) activeChips.push({ key: 'year', label: `Year: ${values.year}` });
  if (values.season) {
    const lbl = SEASONS.find((s) => s.value === values.season)?.label ?? values.season;
    activeChips.push({ key: 'season', label: `Season: ${lbl}` });
  }
  if (values.type) {
    const lbl = FORMATS.find((f) => f.value === values.type)?.label ?? values.type.toUpperCase();
    activeChips.push({ key: 'type', label: `Format: ${lbl}` });
  }
  if (values.status) {
    const lbl = STATUSES.find((s) => s.value === values.status)?.label ?? values.status;
    activeChips.push({ key: 'status', label: `Status: ${lbl}` });
  }
  if (values.min_score) {
    activeChips.push({ key: 'min_score', label: `Score: ${values.min_score}.0+` });
  }

  const hasActiveFilters = activeChips.length > 0;

  const pillClass = (active: boolean, extra?: string) =>
    cn(
      'inline-flex h-[42px] min-w-[108px] shrink-0 items-center justify-between gap-2.5 whitespace-nowrap rounded-xl border px-4 text-[0.85rem] font-medium transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c4b5fd] focus-visible:ring-offset-2 focus-visible:ring-offset-[#13131c] motion-reduce:transition-none',
      active
        ? 'border-transparent text-white [background:linear-gradient(#17102b,#17102b)_padding-box,var(--ax-brand)_border-box] shadow-[0_0_16px_rgba(192,38,211,0.35)]'
        : 'border-[var(--ax-line)] bg-[#0d0d15] text-[#b9b5d6] hover:border-[var(--ax-violet)] hover:text-[var(--ax-text)]',
      extra,
    );

  const leftFilters: Array<{
    key: Exclude<FilterKey, 'genres' | 'tags' | 'order_by'>;
    label: string;
    options: DropdownOption[];
    summary?: string;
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
  ];

  const handleShuffleClick = () => {
    setSpinDeg((d) => d + 360);
    onShuffle?.();
  };

  return (
    <div className="space-y-3">
      <section
        aria-label="Filter and sort anime"
        className="flex flex-wrap items-center gap-[10px] rounded-[16px] border border-[var(--ax-line)] bg-[var(--ax-card)] p-3"
      >
        <div className="flex items-center gap-[10px] md:flex-wrap max-md:w-full max-md:flex-nowrap max-md:overflow-x-auto max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden">
          <Dropdown
            multiple
            searchable
            options={genreAndThemeOptions}
            values={selectedCombined}
            onChangeValues={(next) => {
              const nextGenres = next
                .filter((v) => v.startsWith('genre:'))
                .map((v) => v.slice('genre:'.length));
              const nextTags = next
                .filter((v) => v.startsWith('theme:'))
                .map((v) => v.slice('theme:'.length));
              onApplyGenresAndThemes(nextGenres.join(','), nextTags.join(','));
            }}
            ariaLabel="Filter by Genres & Themes"
            searchPlaceholder="Search genres & themes..."
            triggerClassName={pillClass(selectedCombined.length > 0)}
            renderTrigger={({ open, selectedCount }) => (
              <>
                <span>Genres &amp; Themes{selectedCount > 0 ? ` (${selectedCount})` : ''}</span>
                <ChevronDown
                  className={cn(
                    'h-3.5 w-3.5 shrink-0 transition-transform duration-200 motion-reduce:transition-none',
                    selectedCount > 0 ? 'text-white' : 'text-[var(--ax-accent)]',
                    open && 'rotate-180',
                  )}
                  aria-hidden="true"
                />
              </>
            )}
          />

          {leftFilters.map((f) => {
            const isActive = Boolean(f.summary);
            return (
              <div key={f.key} className="shrink-0">
                <Dropdown
                  options={f.options}
                  value={values[f.key]}
                  onChange={(val) => onApplyFilter(f.key, val)}
                  ariaLabel={`Filter by ${f.label}`}
                  searchPlaceholder={`Search ${f.label.toLowerCase()}...`}
                  triggerClassName={pillClass(isActive)}
                  renderTrigger={({ open }) => (
                    <>
                      <span>
                        {f.label}
                        {f.summary ? `: ${f.summary}` : ''}
                      </span>
                      <ChevronDown
                        className={cn(
                          'h-3.5 w-3.5 shrink-0 transition-transform duration-200 motion-reduce:transition-none',
                          isActive ? 'text-white' : 'text-[var(--ax-accent)]',
                          open && 'rotate-180',
                        )}
                        aria-hidden="true"
                      />
                    </>
                  )}
                />
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-[10px] md:ml-auto max-md:w-full">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onReset}
              className="h-[42px] shrink-0 rounded-xl px-3.5 text-[0.82rem] font-medium text-[var(--ax-accent)] underline-offset-4 transition-colors hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c4b5fd] focus-visible:ring-offset-2 focus-visible:ring-offset-[#13131c] cursor-pointer"
            >
              Clear filters
            </button>
          )}

          <div className="max-md:flex-1">
            <Dropdown
              options={sortOptions}
              value={activeSortValue}
              onChange={(val) => onApplyFilter('order_by', val)}
              ariaLabel="Sort"
              searchPlaceholder="Search sort..."
              align="right"
              triggerClassName={pillClass(false, 'max-md:w-full')}
              renderTrigger={({ open }) => (
                <>
                  <span>Sort: {sortSummary}</span>
                  <ChevronDown
                    className={cn(
                      'h-3.5 w-3.5 shrink-0 text-[var(--ax-accent)] transition-transform duration-200 motion-reduce:transition-none',
                      open && 'rotate-180',
                    )}
                    aria-hidden="true"
                  />
                </>
              )}
            />
          </div>

          {isShuffle && onShuffle && (
            <button
              type="button"
              onClick={handleShuffleClick}
              className="inline-flex h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[image:var(--ax-brand)] px-[18px] text-[0.85rem] font-semibold tracking-[0.04em] text-white shadow-[0_4px_18px_rgba(192,38,211,0.45)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_26px_rgba(192,38,211,0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c4b5fd] focus-visible:ring-offset-2 focus-visible:ring-offset-[#13131c] motion-reduce:transition-none motion-reduce:hover:translate-y-0 cursor-pointer"
            >
              <Shuffle
                className="h-4 w-4 transition-transform duration-500 motion-reduce:transition-none motion-reduce:transform-none"
                style={{ transform: `rotate(${spinDeg}deg)` }}
                aria-hidden="true"
              />
              <span>Shuffle</span>
            </button>
          )}
        </div>
      </section>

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
                } else if (chip.key === 'tags' && chip.removeValue) {
                  const next = selectedTags.filter((t) => t !== chip.removeValue);
                  onApplyFilter('tags', next.join(','));
                } else {
                  onApplyFilter(chip.key, '');
                }
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-accent/40 bg-accent/15 px-3 text-xs font-medium text-text hover:bg-accent/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c4b5fd] cursor-pointer"
            >
              <span>{chip.label}</span>
              <X className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            </button>
          ))}
          <button
            type="button"
            onClick={onReset}
            className="min-h-9 px-2 text-xs font-medium text-muted underline-offset-4 hover:text-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c4b5fd] cursor-pointer"
          >
            Clear all
          </button>
        </div>
      )}
    </div>
  );
}
