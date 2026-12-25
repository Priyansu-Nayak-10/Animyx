'use client';

import { WifiOff, RotateCw } from 'lucide-react';
import Link from 'next/link';

export default function OfflinePage() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#3a2a63] bg-[#14131c] text-[#c084fc]">
        <WifiOff className="h-7 w-7" aria-hidden="true" />
      </div>
      <h1 className="font-heading text-2xl font-bold text-text">You&apos;re offline</h1>
      <p className="mt-2 text-sm text-muted">
        Check your internet connection and try again to load the latest anime schedules and your
        library.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="accent-gradient inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white cursor-pointer"
        >
          <RotateCw className="h-4 w-4" aria-hidden="true" />
          <span>Try again</span>
        </button>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-xl border border-border bg-card px-4 text-sm font-semibold text-text hover:border-accent/50"
        >
          Home
        </Link>
      </div>
    </div>
  );
}
