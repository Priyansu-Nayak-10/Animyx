import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'About',
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6 py-4">
      <div className="space-y-2">
        <h1 className="font-heading text-2xl font-bold text-text sm:text-3xl">
          About Animyx
        </h1>
        <p className="text-sm leading-relaxed text-muted">
          Animyx is an anime discovery, airing schedule, and personal library tracker built for
          keeping up with current seasons and upcoming releases.
        </p>
      </div>

      <section className="space-y-3 rounded-2xl border border-border bg-card p-5 text-sm leading-relaxed text-muted">
        <h2 className="font-heading text-base font-bold text-text">What Animyx offers</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Personal library tracking with ratings, tags, notes, and stacked seasons.</li>
          <li>Weekly airing schedule in your local timezone alongside upcoming releases.</li>
          <li>
            Watch order timelines and English dub availability powered by{' '}
            <a
              href="https://mydublist.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:underline"
            >
              MyDubList
            </a>{' '}
            (CC BY 4.0) and anime metadata from AniList.
          </li>
        </ul>
      </section>

      <div className="flex flex-wrap gap-3 text-xs font-semibold">
        <Link
          href="/explore"
          className="rounded-xl border border-border bg-elevated px-4 py-2.5 text-text transition-colors hover:border-accent/60"
        >
          Explore anime
        </Link>
        <Link
          href="/calendar"
          className="rounded-xl border border-border bg-elevated px-4 py-2.5 text-text transition-colors hover:border-accent/60"
        >
          View calendar
        </Link>
        <Link
          href="/contact"
          className="rounded-xl border border-border bg-elevated px-4 py-2.5 text-text transition-colors hover:border-accent/60"
        >
          Contact
        </Link>
      </div>
    </div>
  );
}
