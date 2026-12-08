'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PaginatorProps {
  currentPage: number;
  lastPage: number;
  hasNextPage: boolean;
  onPageChange: (page: number) => void;
}

function getPageNumbers(current: number, last: number): Array<number | 'ellipsis'> {
  if (last <= 7) {
    return Array.from({ length: last }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  if (current > 3) pages.push('ellipsis');
  const start = Math.max(2, current - 1);
  const end = Math.min(last - 1, current + 1);
  for (let p = start; p <= end; p++) pages.push(p);
  if (current < last - 2) pages.push('ellipsis');
  pages.push(last);
  return pages;
}

export function Paginator({
  currentPage,
  lastPage,
  hasNextPage,
  onPageChange,
}: PaginatorProps) {
  if (lastPage <= 1 && currentPage <= 1 && !hasNextPage) return null;
  const effectiveLast = Math.max(lastPage, currentPage);
  const items = getPageNumbers(currentPage, effectiveLast);

  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
      <button
        type="button"
        disabled={currentPage <= 1}
        onClick={() => onPageChange(currentPage - 1)}
        aria-label="Previous page"
        className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-border bg-card px-3 text-xs font-medium text-text transition-colors hover:border-accent/50 disabled:opacity-40 cursor-pointer"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        <span>Prev</span>
      </button>

      {items.map((item, idx) =>
        item === 'ellipsis' ? (
          <span key={`e-${idx}`} className="px-2 text-xs text-muted">
            …
          </span>
        ) : (
          <button
            key={item}
            type="button"
            aria-current={item === currentPage ? 'page' : undefined}
            onClick={() => onPageChange(item)}
            className={cn(
              'flex min-h-11 min-w-11 items-center justify-center rounded-xl border px-3 text-xs font-semibold tabular-nums transition-colors cursor-pointer',
              item === currentPage
                ? 'accent-gradient border-transparent text-white shadow-sm'
                : 'border-border bg-card text-muted hover:border-accent/50 hover:text-text',
            )}
          >
            {item}
          </button>
        ),
      )}

      <button
        type="button"
        disabled={!hasNextPage && currentPage >= effectiveLast}
        onClick={() => onPageChange(currentPage + 1)}
        aria-label="Next page"
        className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-border bg-card px-3 text-xs font-medium text-text transition-colors hover:border-accent/50 disabled:opacity-40 cursor-pointer"
      >
        <span>Next</span>
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </nav>
  );
}
