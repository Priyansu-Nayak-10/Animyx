import { cn } from '@/lib/utils';
import {
  ACTIVE_LIBRARY_STATUSES,
  type LibraryStatus,
} from '@/lib/libraryStatus';

export type { LibraryStatus };

const STATUS_META: Record<LibraryStatus, { label: string; colorClass: string }> = {
  watching: {
    label: 'Watching',
    colorClass: 'border-status-watching/35 bg-status-watching/15 text-status-watching',
  },
  completed: {
    label: 'Completed',
    colorClass: 'border-status-completed/35 bg-status-completed/15 text-status-completed',
  },
  plan_to_watch: {
    label: 'Plan to Watch',
    colorClass: 'border-status-plan/35 bg-status-plan/15 text-status-plan',
  },
  dropped: {
    label: 'Dropped',
    colorClass: 'border-status-dropped/35 bg-status-dropped/15 text-status-dropped',
  },
};

export function StatusBadge({ status, className }: { status: LibraryStatus; className?: string }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
        meta.colorClass,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}

export const LIBRARY_STATUSES = ACTIVE_LIBRARY_STATUSES;
