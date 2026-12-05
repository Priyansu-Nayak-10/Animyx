import type { HTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
}

export function Card({ className, elevated = false, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-[var(--border-subtle)] p-6',
        elevated ? 'bg-[var(--bg-elevated)]' : 'bg-[var(--bg-surface)]/90 backdrop-blur-xl',
        className,
      )}
      {...props}
    />
  );
}
