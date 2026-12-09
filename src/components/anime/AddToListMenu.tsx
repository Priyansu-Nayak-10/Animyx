'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';
import type { AnimeSnapshot } from '@/lib/actions/snapshot';
import {
  getAllowedStatuses,
  getStatusLabel,
  type LibraryStatus,
} from '@/lib/libraryStatus';
import { cn } from '@/lib/utils';

interface AddToListMenuProps {
  anilistId: number;
  airingStatus?: string | null;
  snapshot?: Partial<AnimeSnapshot>;
  variant?: 'primary' | 'secondary' | 'card';
  onOpenChange?: (open: boolean) => void;
}

export function AddToListMenu({
  anilistId,
  airingStatus,
  snapshot,
  variant = 'primary',
  onOpenChange,
}: AddToListMenuProps) {
  const { entries, saveLibraryStatus, removeLibraryEntry } = useLibrary();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const current = entries.get(anilistId);

  const effectiveAiringStatus = airingStatus ?? current?.airing_status ?? null;
  const options = getAllowedStatuses(effectiveAiringStatus, current?.status ?? null);
  const currentLabel = current ? getStatusLabel(current.status) : null;

  const setMenuOpen = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const isCard = variant === 'card';

  return (
    <div
      ref={containerRef}
      className={cn('relative', isCard ? 'w-full' : 'inline-block')}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setMenuOpen(!open);
        }}
        className={cn(
          'inline-flex items-center justify-between gap-1.5 font-semibold transition-all cursor-pointer',
          isCard
            ? 'h-9 w-full rounded-lg px-3 text-xs accent-gradient text-white shadow-md hover:opacity-95'
            : variant === 'primary'
              ? 'min-h-11 rounded-xl px-4 text-sm accent-gradient text-white shadow-lg shadow-accent-from/25 hover:opacity-95'
              : 'min-h-11 rounded-xl px-4 text-sm border border-border bg-elevated text-text hover:border-accent/50',
        )}
      >
        <span className="flex items-center gap-1.5 truncate">
          {current ? (
            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">{currentLabel || 'Add to List'}</span>
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Choose list status"
          className={cn(
            'absolute z-50 rounded-xl border border-border bg-elevated p-1 shadow-2xl',
            isCard ? 'right-0 bottom-10 left-0' : 'left-0 mt-2 w-52 rounded-2xl p-1.5',
          )}
        >
          {options.map((status) => (
            <button
              key={status}
              type="button"
              role="option"
              aria-selected={false}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setMenuOpen(false);
                void saveLibraryStatus(anilistId, status as LibraryStatus, snapshot);
              }}
              className={cn(
                'flex w-full items-center justify-between rounded-lg px-2.5 text-left text-text transition-colors hover:bg-white/10 cursor-pointer',
                isCard ? 'min-h-8 text-xs' : 'min-h-10 rounded-xl px-3 text-sm',
              )}
            >
              <span>{getStatusLabel(status)}</span>
            </button>
          ))}
          {current && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setMenuOpen(false);
                void removeLibraryEntry(anilistId);
              }}
              className={cn(
                'mt-1 flex w-full items-center gap-2 border-t border-border text-left text-status-dropped hover:bg-status-dropped/10 cursor-pointer',
                isCard ? 'min-h-8 rounded-lg px-2.5 pt-1 text-xs' : 'min-h-10 rounded-xl px-3 pt-1 text-sm',
              )}
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Remove from List</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
