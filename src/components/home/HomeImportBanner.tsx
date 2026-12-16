'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';

export function HomeImportBanner() {
  const { user, entries } = useLibrary();

  if (user && entries.size > 20) return null;

  return (
    <section className="accent-gradient relative overflow-hidden rounded-2xl border border-white/20 p-6 text-white shadow-[0_22px_55px_-12px_rgba(124,58,237,0.36),inset_0_1px_0_rgba(255,255,255,0.22)] sm:px-9 sm:py-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.14) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-12 h-64 w-64 rounded-full bg-white/15 blur-3xl"
      />

      <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
        <div className="max-w-2xl space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-white/25 bg-bg/35 px-2.5 py-0.5 text-[10px] font-bold tracking-widest uppercase text-white backdrop-blur-xs">
              1-CLICK MIGRATION
            </span>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-white/90">
              <span className="rounded bg-white/15 px-2 py-0.5">XML</span>
              <span className="rounded bg-white/15 px-2 py-0.5">JSON</span>
              <span className="rounded bg-white/15 px-2 py-0.5">CSV</span>
            </div>
          </div>

          <h2 className="font-heading text-2xl font-extrabold tracking-tight text-white sm:text-[28px]">
            Already tracking on MyAnimeList?
          </h2>

          <p className="text-sm font-medium leading-relaxed text-white/90 sm:text-[15px]">
            Create a free account and import your list. Export to JSON or CSV anytime.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          {!user && (
            <Link
              href="/signup"
              className="inline-flex min-h-11 items-center rounded-xl bg-white px-5 text-sm font-semibold text-bg shadow-md transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Create free account
            </Link>
          )}
          <Link
            href={user ? '/profile?tab=settings' : '/signup'}
            className="group inline-flex min-h-11 items-center gap-2.5 rounded-xl border border-white/15 bg-bg px-5 py-3 text-sm font-bold tracking-wide text-text shadow-[0_12px_28px_rgba(10,10,15,0.55)] transition-all hover:border-accent/60 hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <span className="rounded bg-[#2E51A2] px-1.5 py-0.5 text-[10px] font-extrabold tracking-tight text-white">
              MAL
            </span>
            <span>Import from MAL</span>
            <ArrowRight
              className="h-4 w-4 text-accent transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </section>
  );
}
