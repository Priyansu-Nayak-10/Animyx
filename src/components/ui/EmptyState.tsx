import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  message: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon: Icon,
  title,
  message,
  actionLabel,
  actionHref,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex min-h-[36vh] flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface p-8 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-elevated text-muted">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="font-heading text-lg font-semibold text-text">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-muted">{message}</p>
      {actionLabel && actionHref && (
        <Link
          href={actionHref}
          className="accent-gradient mt-5 inline-flex min-h-11 items-center rounded-xl px-5 text-sm font-semibold text-white transition-opacity hover:opacity-95"
        >
          {actionLabel}
        </Link>
      )}
      {actionLabel && !actionHref && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="accent-gradient mt-5 inline-flex min-h-11 items-center rounded-xl px-5 text-sm font-semibold text-white transition-opacity hover:opacity-95 cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
