'use client';

import { useState } from 'react';
import { Check, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { LIBRARY_STATUSES, type LibraryStatus } from '@/components/ui/StatusBadge';
import { cn } from '@/lib/utils';

interface AddToListMenuProps {
  anilistId: number;
  variant?: 'primary' | 'secondary';
}

export function AddToListMenu({ anilistId, variant = 'primary' }: AddToListMenuProps) {
  const { entries, saveLibraryStatus, removeLibraryEntry } = useLibrary();
  const [open, setOpen] = useState(false);
  const current = entries.get(anilistId);

  const currentLabel = LIBRARY_STATUSES.find((s) => s.value === current?.status)?.label;

  return (
    <div className="relative inline-block">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-all cursor-pointer',
          variant === 'primary'
            ? 'accent-gradient text-white shadow-lg shadow-accent-from/25 hover:opacity-95'
            : 'border border-border bg-elevated text-text hover:border-accent/50',
        )}
      >
        {current ? <Check className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
        <span>{currentLabel || 'Add to library'}</span>
        <ChevronDown className="h-4 w-4 opacity-80" aria-hidden="true" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div
            role="listbox"
            aria-label="Choose library status"
            className="absolute left-0 z-40 mt-2 w-52 rounded-2xl border border-border bg-elevated p-1.5 shadow-2xl"
          >
            {LIBRARY_STATUSES.map((item) => {
              const selected = current?.status === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    setOpen(false);
                    void saveLibraryStatus(anilistId, item.value as LibraryStatus);
                  }}
                  className={cn(
                    'flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-left text-sm transition-colors cursor-pointer',
                    selected ? 'bg-accent-from/20 text-accent' : 'text-text hover:bg-white/5',
                  )}
                >
                  <span>{item.label}</span>
                  {selected && <Check className="h-4 w-4" />}
                </button>
              );
            })}
            {current && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  void removeLibraryEntry(anilistId);
                }}
                className="mt-1 flex min-h-11 w-full items-center gap-2 rounded-xl border-t border-border px-3 pt-1 text-left text-sm text-status-dropped hover:bg-status-dropped/10 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>Remove</span>
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
