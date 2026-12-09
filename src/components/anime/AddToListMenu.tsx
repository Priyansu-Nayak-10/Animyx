'use client';

import { Check, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';
import type { AnimeSnapshot } from '@/lib/actions/snapshot';
import {
  getAllowedStatuses,
  getStatusLabel,
  type LibraryStatus,
} from '@/lib/libraryStatus';
import { Dropdown } from '@/components/ui/Dropdown';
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
  const current = entries.get(anilistId);

  const effectiveAiringStatus = airingStatus ?? current?.airing_status ?? null;
  const options = getAllowedStatuses(effectiveAiringStatus, current?.status ?? null).map(
    (status) => ({
      value: status,
      label: getStatusLabel(status),
    }),
  );
  const currentLabel = current ? getStatusLabel(current.status) : null;
  const isCard = variant === 'card';

  return (
    <Dropdown
      options={options}
      value=""
      ariaLabel={currentLabel ? `List status: ${currentLabel}` : 'Add to List'}
      onChange={(val) => {
        void saveLibraryStatus(anilistId, val as LibraryStatus, snapshot);
      }}
      onOpenChange={onOpenChange}
      searchable={false}
      footerAction={
        current
          ? {
              label: 'Remove from List',
              icon: <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
              danger: true,
              onClick: () => void removeLibraryEntry(anilistId),
            }
          : undefined
      }
      triggerClassName={cn(
        'inline-flex items-center justify-between gap-1.5 font-semibold transition-all',
        isCard
          ? 'h-9 w-full rounded-lg px-3 text-xs accent-gradient text-white shadow-md hover:opacity-95 border-0'
          : variant === 'primary'
            ? 'min-h-11 rounded-xl px-4 text-sm accent-gradient text-white shadow-lg shadow-accent-from/25 hover:opacity-95 border-0'
            : 'min-h-11 rounded-xl px-4 text-sm border border-border bg-elevated text-text hover:border-accent/50',
      )}
      renderTrigger={({ open }) => (
        <>
          <span className="flex items-center gap-1.5 truncate">
            {current ? (
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">{currentLabel || 'Add to List'}</span>
          </span>
          <ChevronDown
            className={cn('h-3.5 w-3.5 shrink-0 opacity-85 transition-transform', open && 'rotate-180')}
            aria-hidden="true"
          />
        </>
      )}
    />
  );
}
