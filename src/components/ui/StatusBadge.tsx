import { cn } from '@/lib/utils';

export type LibraryStatus = 'watching' | 'completed' | 'plan_to_watch' | 'dropped';

const STATUS_META: Record<LibraryStatus, { label: string; colorClass: string }> = {
  watching: {
    label: 'Watching',
    colorClass: 'border-[#60A5FA]/35 bg-[#60A5FA]/15 text-[#60A5FA]',
  },
  completed: {
    label: 'Completed',
    colorClass: 'border-[#4ADE80]/35 bg-[#4ADE80]/15 text-[#4ADE80]',
  },
  plan_to_watch: {
    label: 'Plan to Watch',
    colorClass: 'border-[#FBBF24]/35 bg-[#FBBF24]/15 text-[#FBBF24]',
  },
  dropped: {
    label: 'Dropped',
    colorClass: 'border-[#F87171]/35 bg-[#F87171]/15 text-[#F87171]',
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

export const LIBRARY_STATUSES: Array<{ value: LibraryStatus; label: string }> = [
  { value: 'watching', label: 'Watching' },
  { value: 'plan_to_watch', label: 'Plan to Watch' },
  { value: 'completed', label: 'Completed' },
  { value: 'dropped', label: 'Dropped' },
];
