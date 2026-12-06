import Link from 'next/link';
import { Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[55vh] max-w-lg flex-col items-center justify-center rounded-2xl border border-border bg-surface p-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-elevated text-accent">
        <Compass className="h-6 w-6" aria-hidden="true" />
      </div>
      <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-accent">404</p>
      <h1 className="mt-1 font-heading text-2xl font-bold text-text">Page not found</h1>
      <p className="mt-2 text-sm text-muted">
        The anime or page you&apos;re looking for doesn&apos;t exist or may have moved.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className="accent-gradient inline-flex min-h-11 items-center rounded-xl px-5 text-sm font-semibold text-white transition-opacity hover:opacity-95"
        >
          Back to Home
        </Link>
        <Link
          href="/discover"
          className="inline-flex min-h-11 items-center rounded-xl border border-border bg-elevated px-5 text-sm font-medium text-text transition-colors hover:border-accent/60"
        >
          Discover Anime
        </Link>
      </div>
    </div>
  );
}
