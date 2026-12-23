'use client';

import { LayoutGrid, List } from 'lucide-react';
import { PageHero } from '@/components/ui/PageHero';
import { cn } from '@/lib/utils';

interface LibraryHeroProps {
  view: 'list' | 'grid';
  onViewChange: (view: 'list' | 'grid') => void;
  showViewToggle?: boolean;
}

export function LibraryHero({
  view,
  onViewChange,
  showViewToggle = true,
}: LibraryHeroProps) {
  return (
    <PageHero
      title="Library"
      subtitle="Track anime, ratings, personal notes, tags, and dub watch."
      kanji="星"
      rightSlot={
        showViewToggle ? (
          <div
            role="group"
            aria-label="Library view mode"
            className="flex gap-1 rounded-[14px] border border-[var(--ax-line)] bg-[rgba(19,19,28,0.85)] p-1"
          >
            <button
              type="button"
              aria-pressed={view === 'list'}
              onClick={() => onViewChange('list')}
              className={cn(
                'flex items-center gap-[7px] rounded-[10px] px-4 py-[9px] text-[0.82rem] font-medium transition-all duration-200 cursor-pointer',
                view === 'list'
                  ? 'bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-white shadow-[0_4px_16px_rgba(192,38,211,0.4)]'
                  : 'text-[var(--ax-muted)] hover:text-[var(--ax-text)]',
              )}
            >
              <List className="h-[15px] w-[15px]" aria-hidden="true" />
              <span>List</span>
            </button>

            <button
              type="button"
              aria-pressed={view === 'grid'}
              onClick={() => onViewChange('grid')}
              className={cn(
                'flex items-center gap-[7px] rounded-[10px] px-4 py-[9px] text-[0.82rem] font-medium transition-all duration-200 cursor-pointer',
                view === 'grid'
                  ? 'bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-white shadow-[0_4px_16px_rgba(192,38,211,0.4)]'
                  : 'text-[var(--ax-muted)] hover:text-[var(--ax-text)]',
              )}
            >
              <LayoutGrid className="h-[15px] w-[15px]" aria-hidden="true" />
              <span>Grid</span>
            </button>
          </div>
        ) : null
      }
    />
  );
}
