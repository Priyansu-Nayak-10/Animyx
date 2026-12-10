'use client';

import { Search } from 'lucide-react';
import { Dropdown } from '@/components/ui/Dropdown';
import type { SortKey } from './libraryUtils';

interface LibraryToolbarProps {
  search: string;
  onSearchChange: (val: string) => void;
  sortBy: SortKey;
  onSortChange: (val: SortKey) => void;
  tagFilter: string;
  onTagChange: (val: string) => void;
  allTags: string[];
}

export function LibraryToolbar({
  search,
  onSearchChange,
  sortBy,
  onSortChange,
  tagFilter,
  onTagChange,
  allTags,
}: LibraryToolbarProps) {
  return (
    <section
      aria-label="Filter and sort library"
      className="mt-1.5 grid grid-cols-1 gap-3 rounded-2xl border border-[var(--ax-line)] bg-[var(--ax-card)] p-3 md:grid-cols-[1.5fr_1fr_1fr]"
    >
      <div className="relative">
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
        triggerClassName="h-[46px] w-full rounded-xl border-[var(--ax-line)] bg-[#0d0d15] px-3.5 text-[0.88rem] font-medium text-[var(--ax-text)] focus-visible:border-[var(--ax-violet)] focus-visible:shadow-[0_0_0_3px_rgba(124,58,237,0.28)]"
      />

      <Dropdown
        ariaLabel="Filter by tag"
        value={tagFilter}
        onChange={onTagChange}
        searchable={allTags.length > 8}
        options={[
          { value: '', label: 'All tags' },
          ...allTags.map((t) => ({ value: t, label: `#${t}` })),
        ]}
        triggerClassName="h-[46px] w-full rounded-xl border-[var(--ax-line)] bg-[#0d0d15] px-3.5 text-[0.88rem] font-medium text-[var(--ax-text)] focus-visible:border-[var(--ax-violet)] focus-visible:shadow-[0_0_0_3px_rgba(124,58,237,0.28)]"
      />
    </section>
  );
}
