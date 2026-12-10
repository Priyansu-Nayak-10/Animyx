import { cn } from '@/lib/utils';

export type StatusChipTone = 'done' | 'live' | 'upcoming';

interface StatusChipProps {
  tone: StatusChipTone;
  label?: string;
  className?: string;
}

const DEFAULT_LABELS: Record<StatusChipTone, string> = {
  done: 'AIRED',
  live: 'AIRING NOW',
  upcoming: 'UPCOMING',
};

export function StatusChip({ tone, label, className }: StatusChipProps) {
  const text = label ?? DEFAULT_LABELS[tone];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.14em] uppercase',
        tone === 'done' && 'bg-white/[0.06] text-[var(--muted)]',
        tone === 'live' && 'border border-[rgba(192,38,211,0.45)] bg-[rgba(192,38,211,0.18)] text-[#f0abfc]',
        tone === 'upcoming' && 'border border-[rgba(124,58,237,0.38)] bg-[rgba(124,58,237,0.16)] text-[var(--accent)]',
        className,
      )}
    >
      {tone === 'live' && (
        <span
          aria-hidden="true"
          className="pulse-dot h-2 w-2 rounded-full bg-[var(--magenta)]"
        />
      )}
      <span>{text}</span>
    </span>
  );
}
