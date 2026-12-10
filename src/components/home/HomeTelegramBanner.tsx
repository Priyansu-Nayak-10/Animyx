'use client';

import Link from 'next/link';
import { useLibrary } from '@/components/providers/LibraryProvider';

export function HomeTelegramBanner() {
  const { user } = useLibrary();

  if (!user) return null;

  return (
    <section className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-card px-5 py-4 sm:flex-row sm:items-center">
      <p className="text-xs text-muted sm:text-sm">
        <strong className="font-semibold text-text">Never miss an episode.</strong>{' '}
        Get release, sequel and season-finale alerts in Telegram.
      </p>
      <Link
        href="/profile?tab=settings"
        className="accent-gradient inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 sm:text-sm"
      >
        Connect Telegram
      </Link>
    </section>
  );
}
