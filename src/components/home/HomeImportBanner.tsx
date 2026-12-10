'use client';

import Link from 'next/link';
import { useLibrary } from '@/components/providers/LibraryProvider';

export function HomeImportBanner() {
  const { user, entries } = useLibrary();

  if (user && entries.size > 20) return null;

  return (
    <section className="accent-gradient flex flex-col justify-between gap-4 rounded-2xl p-6 text-white shadow-lg sm:flex-row sm:items-center sm:p-7">
      <div className="space-y-1">
        <h2 className="font-heading text-xl font-bold sm:text-2xl">
          Already tracking on MyAnimeList?
        </h2>
        <p className="text-sm text-white/85">
          Create a free account and import your list. Export to JSON or CSV anytime.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {user ? (
          <Link
            href="/profile?tab=settings"
            className="inline-flex min-h-11 items-center rounded-xl bg-bg px-5 text-sm font-semibold text-text transition-opacity hover:opacity-90"
          >
            Import from MAL
          </Link>
        ) : (
          <>
            <Link
              href="/signup"
              className="inline-flex min-h-11 items-center rounded-xl bg-white px-5 text-sm font-semibold text-bg transition-opacity hover:opacity-90"
            >
              Create free account
            </Link>
            <Link
              href="/signup"
              className="inline-flex min-h-11 items-center rounded-xl bg-bg px-5 text-sm font-semibold text-text transition-opacity hover:opacity-90"
            >
              Import from MAL
            </Link>
          </>
        )}
      </div>
    </section>
  );
}
