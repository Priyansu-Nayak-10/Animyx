'use client';

import { useEffect } from 'react';
import { AlertCircle, RotateCw } from 'lucide-react';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') {
      console.error('[app/error]', error);
    }
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[50vh] max-w-lg flex-col items-center justify-center rounded-2xl border border-border bg-surface p-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-status-dropped/15 text-status-dropped">
        <AlertCircle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="mt-4 font-heading text-xl font-bold text-text">
        Can&apos;t reach the anime service right now
      </h1>
      <p className="mt-2 text-sm text-muted">
        Something went wrong while loading this page. Your library and navigation are still safe.
      </p>
      <button
        type="button"
        onClick={() => reset()}
        className="accent-gradient mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-95"
      >
        <RotateCw className="h-4 w-4" aria-hidden="true" />
        Retry
      </button>
    </div>
  );
}
