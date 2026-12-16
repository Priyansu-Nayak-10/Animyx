'use client';

import Link from 'next/link';
import { Send } from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';

export function HomeTelegramBanner() {
  const { user } = useLibrary();

  if (!user) return null;

  return (
    <section className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card px-5 py-4 transition-colors hover:border-accent/40 sm:px-7 lg:flex-row lg:items-center">
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center">
        <div
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/35 bg-accent-tint text-accent shadow-[0_0_16px_rgba(124,58,237,0.2)]"
        >
          <Send className="h-4 w-4" />
        </div>

        <div className="space-y-1.5">
          <p className="text-xs leading-snug text-muted sm:text-sm">
            <strong className="font-semibold text-text">Never miss an episode.</strong>{' '}
            Get release, sequel and season-finale alerts in Telegram.
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-md border border-border bg-bg px-2 py-0.5 text-[10px] font-medium text-accent">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent" />
              Episode Drop
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-border bg-bg px-2 py-0.5 text-[10px] font-medium text-accent-pink">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent-pink" />
              Sequel Announced
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-border bg-bg px-2 py-0.5 text-[10px] font-medium text-status-plan">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-status-plan" />
              Season Finale
            </span>
          </div>
        </div>
      </div>

      <Link
        href="/profile?tab=settings"
        className="accent-gradient inline-flex min-h-10 w-full shrink-0 items-center justify-center gap-2 rounded-xl px-5 text-xs font-bold text-white shadow-[0_0_24px_rgba(124,58,237,0.38)] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:w-auto sm:text-sm"
      >
        <Send className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Connect Telegram</span>
      </Link>
    </section>
  );
}
