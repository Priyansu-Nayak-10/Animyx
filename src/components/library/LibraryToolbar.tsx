'use client';

import { Search } from 'lucide-react';
import { Dropdown } from '@/components/ui/Dropdown';
import type { LibraryTypeFilter, SortKey } from './libraryUtils';

interface LibraryToolbarProps {
  search: string;
  onSearchChange: (val: string) => void;
  sortBy: SortKey;
  onSortChange: (val: SortKey) => void;
  typeFilter: LibraryTypeFilter;
  onTypeChange: (val: LibraryTypeFilter) => void;
  tagFilter: string;
  onTagChange: (val: string) => void;
  allTags: string[];
}

export function LibraryToolbar({
  search,
  onSearchChange,
  sortBy,
  onSortChange,
  typeFilter,
  onTypeChange,
  tagFilter,
  onTagChange,
  allTags,
}: LibraryToolbarProps) {
  const tagOptions =
    allTags.length > 0
      ? [
          { value: '', label: 'All tags' },
          ...allTags.map((t) => ({ value: t, label: `#${t}` })),
        ]
      : [
          { value: '', label: 'All tags' },
          {
            value: '__no_tags__',
            label:
              'No tags yet. Tags are your own labels, like Favourite or Rewatch. Add them via Edit on any anime card.',
            disabled: true,
          },
        ];

  return (
    <section
      aria-label="Filter and sort library"
      className="mt-1.5 grid grid-cols-1 gap-3 rounded-2xl border border-[var(--ax-line)] bg-[var(--ax-card)] p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_minmax(195px,1fr)_minmax(195px,1fr)_minmax(195px,1fr)]"
    >
      <div className="relative sm:col-span-2 lg:col-span-1">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-[17px] w-[17px] -translate-y-1/2 text-[var(--ax-muted)]"
          strokeWidth={1.8}
          aria-hidden="true"
        />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search your library…"
          aria-label="Search your library"
          className="h-[46px] w-full rounded-xl border border-[var(--ax-line)] bg-[#0d0d15] pr-3.5 pl-[42px] text-[0.88rem] text-[var(--ax-text)] placeholder:text-[var(--ax-muted)] transition-all outline-none focus:border-[var(--ax-violet)] focus:shadow-[0_0_0_3px_rgba(124,58,237,0.28)]"
        />
      </div>

      <Dropdown
        ariaLabel="Sort library"
        value={sortBy}
        onChange={(val) => onSortChange(val as SortKey)}
        searchable={false}
        options={[
          { value: 'updated', label: 'Sort: Recently updated' },
          { value: 'title', label: 'Sort: Title' },
          { value: 'rating', label: 'Sort: Rating' },
        ]}
        triggerClassName="h-[46px] w-full whitespace-nowrap rounded-xl border-[var(--ax-line)] bg-[#0d0d15] px-3.5 text-[0.88rem] font-medium text-[var(--ax-text)] focus-visible:border-[var(--ax-violet)] focus-visible:shadow-[0_0_0_3px_rgba(124,58,237,0.28)]"
      />

      <Dropdown
        ariaLabel="Filter by type"
        value={typeFilter}
        onChange={(val) => onTypeChange(val as LibraryTypeFilter)}
        searchable={false}
        options={[
          { value: 'all', label: 'All types' },
          { value: 'movies', label: 'Movies' },
          { value: 'series', label: 'Series' },
        ]}
        triggerClassName="h-[46px] w-full whitespace-nowrap rounded-xl border-[var(--ax-line)] bg-[#0d0d15] px-3.5 text-[0.88rem] font-medium text-[var(--ax-text)] focus-visible:border-[var(--ax-violet)] focus-visible:shadow-[0_0_0_3px_rgba(124,58,237,0.28)]"
      />

      <Dropdown
        ariaLabel="Filter by tag"
        value={tagFilter}
        onChange={onTagChange}
        searchable={allTags.length > 8}
        options={tagOptions}
        panelClassName={allTags.length === 0 ? 'max-w-[min(320px,calc(100vw-24px))]' : undefined}
        triggerClassName="h-[46px] w-full whitespace-nowrap rounded-xl border-[var(--ax-line)] bg-[#0d0d15] px-3.5 text-[0.88rem] font-medium text-[var(--ax-text)] focus-visible:border-[var(--ax-violet)] focus-visible:shadow-[0_0_0_3px_rgba(124,58,237,0.28)]"
      />
    </section>
  );
}
