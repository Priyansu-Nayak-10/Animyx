'use client';

import { useRouter } from 'next/navigation';
import { AlertCircle, RotateCw } from 'lucide-react';

interface SectionErrorProps {
  title?: string;
  message?: string;
}

export function SectionError({
  title,
  message = "Can't reach the anime service right now",
}: SectionErrorProps) {
  const router = useRouter();

  return (
    <section className="space-y-3">
      {title && <h2 className="font-heading text-xl font-bold text-text">{title}</h2>}
      <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-border bg-surface p-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-status-dropped/15 text-status-dropped">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-sm text-muted">{message}</p>
        </div>
        <button
          type="button"
          onClick={() => router.refresh()}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-border bg-elevated px-4 py-2 text-sm font-medium text-text transition-colors hover:border-accent/60 hover:text-accent"
        >
          <RotateCw className="h-4 w-4" aria-hidden="true" />
          Retry
        </button>
      </div>
    </section>
  );
}
