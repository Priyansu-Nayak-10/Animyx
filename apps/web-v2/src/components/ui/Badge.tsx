import type { HTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

type BadgeTone = 'default' | 'brand' | 'watching' | 'plan' | 'completed' | 'dropped' | 'warning';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

const toneClasses: Record<BadgeTone, string> = {
  default: 'bg-white/[0.06] text-[var(--text-secondary)] border-[var(--border-subtle)]',
  brand: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  watching: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  plan: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  completed: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  dropped: 'bg-red-500/15 text-red-400 border-red-500/30',
  warning: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
};

export function Badge({ className, tone = 'default', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums',
        toneClasses[tone],
        className,
      )}
      {...props}
    />
  );
}
