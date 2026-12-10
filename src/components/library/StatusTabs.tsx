'use client';

import { cn } from '@/lib/utils';
import type { LibraryTab } from './libraryUtils';

export interface StatusTabItem {
  key: LibraryTab;
  label: string;
  count: number;
  dotColor?: string;
}

interface StatusTabsProps {
  items: StatusTabItem[];
  activeKey: LibraryTab;
  onChange: (key: LibraryTab) => void;
}

export function StatusTabs({ items, activeKey, onChange }: StatusTabsProps) {
  return (
    <nav
      role="tablist"
      aria-label="Library tabs"
      className="no-scrollbar mt-[22px] flex gap-2.5 overflow-x-auto px-0.5 pt-1.5 pb-3"
    >
      {items.map((tab) => {
        const active = tab.key === activeKey;
        return (
          <button
            key={tab.key}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(tab.key)}
            className={cn(
              'flex shrink-0 items-center gap-[9px] rounded-xl border px-4 py-[11px] text-[0.9rem] font-medium transition-all duration-200 cursor-pointer',
              active
                ? 'border-transparent bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-white shadow-[0_6px_22px_rgba(192,38,211,0.45)]'
                : 'border-[var(--ax-line)] bg-[var(--ax-card)] text-[#b9b5d6] hover:border-[var(--ax-violet)] hover:text-[var(--ax-text)]',
            )}
          >
            {tab.dotColor && (
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: active ? '#ffffff' : tab.dotColor }}
              />
            )}
            <span>{tab.label}</span>
            <span
              className={cn(
                'min-w-[22px] rounded-full px-[7px] py-[2px] text-center text-[0.72rem] tabular-nums',
                active ? 'bg-white/22 text-white' : 'bg-white/[0.07] text-current',
              )}
            >
              {tab.count}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
