'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface TabItem<T extends string = string> {
  key: T;
  label: string;
  count?: number;
  dotClassName?: string;
  icon?: ReactNode;
}

interface TabsProps<T extends string> {
  items: Array<TabItem<T>>;
  activeKey: T;
  onChange: (key: T) => void;
  ariaLabel: string;
  className?: string;
}

export function Tabs<T extends string>({
  items,
  activeKey,
  onChange,
  ariaLabel,
  className,
}: TabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn('no-scrollbar flex gap-2 overflow-x-auto pb-1', className)}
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
              'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer tabular-nums',
              active
                ? 'accent-gradient border-transparent text-white shadow-md'
                : 'border-border bg-card text-muted hover:text-text',
            )}
          >
            {tab.dotClassName && (
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  active ? 'bg-white' : tab.dotClassName,
                )}
              />
            )}
            {tab.icon}
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span className="rounded-full bg-black/25 px-2 py-0.5 text-xs">
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
