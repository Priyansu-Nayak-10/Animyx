'use client';

import Link from 'next/link';
import { KanjiWatermark } from '@/components/ui/KanjiWatermark';

type EmptyVariant = 'dub_watch' | 'following' | 'filtered' | 'emptyTab';

interface LibraryEmptyStateProps {
  variant: EmptyVariant;
  title?: string;
  message?: string;
  onClearFilters?: () => void;
}

export function LibraryEmptyState({
  variant,
  title,
  message,
  onClearFilters,
}: LibraryEmptyStateProps) {
  if (variant === 'following') {
    return (
      <div className="ax-empty flex flex-col items-center px-4 py-12 text-center">
        <KanjiWatermark kanji="追" className="text-[6rem] opacity-35" />
        <h4 className="font-ax-display mt-2.5 mb-1.5 text-[1.8rem] tracking-[0.05em] text-[var(--ax-text)]">
          No followed upcoming anime yet
        </h4>
        <p className="mb-[18px] max-w-md text-[0.9rem] text-[var(--ax-muted)]">
          Tap Follow on any upcoming anime in Explore or Calendar to get notified when its release date is confirmed or it premieres.
        </p>
        <Link
          href="/calendar#upcoming"
          className="rounded-xl border border-[var(--ax-violet)] px-[22px] py-[11px] font-medium tracking-[0.06em] text-[var(--ax-text)] transition-all hover:border-transparent hover:bg-[linear-gradient(135deg,#7c3aed,#c026d3)] hover:shadow-[0_6px_22px_rgba(192,38,211,0.45)]"
        >
          ✦ Browse Upcoming
        </Link>
      </div>
    );
  }

  if (variant === 'dub_watch') {
    return (
      <div className="ax-empty flex flex-col items-center px-4 py-12 text-center">
        <KanjiWatermark kanji="声" className="text-[6rem] opacity-35" />
        <h4 className="font-ax-display mt-2.5 mb-1.5 text-[1.8rem] tracking-[0.05em] text-[var(--ax-text)]">
          No anime in Dub Watch yet
        </h4>
        <p className="mb-[18px] max-w-md text-[0.9rem] text-[var(--ax-muted)]">
          Tap &ldquo;Notify me for dub&rdquo; on any anime page without a complete English dub to track it here.
        </p>
        <Link
          href="/explore"
          className="rounded-xl border border-[var(--ax-violet)] px-[22px] py-[11px] font-medium tracking-[0.06em] text-[var(--ax-text)] transition-all hover:border-transparent hover:bg-[linear-gradient(135deg,#7c3aed,#c026d3)] hover:shadow-[0_6px_22px_rgba(192,38,211,0.45)]"
        >
          ✦ Explore Anime
        </Link>
      </div>
    );
  }

  if (variant === 'filtered') {
    return (
      <div className="ax-empty flex flex-col items-center px-4 py-12 text-center">
        <span aria-hidden="true" className="text-5xl leading-none text-[var(--ax-violet)] opacity-45">
          ✦
        </span>
        <h4 className="font-ax-display mt-2.5 mb-1.5 text-[1.8rem] tracking-[0.05em] text-[var(--ax-text)]">
          Nothing here yet
        </h4>
        <p className="mb-[18px] text-[0.9rem] text-[var(--ax-muted)]">
          Try another search, tag or tab.
        </p>
        {onClearFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="rounded-xl border border-[var(--ax-violet)] px-[22px] py-[11px] font-medium tracking-[0.06em] text-[var(--ax-text)] transition-all hover:border-transparent hover:bg-[linear-gradient(135deg,#7c3aed,#c026d3)] hover:shadow-[0_6px_22px_rgba(192,38,211,0.45)] cursor-pointer"
          >
            Clear filters
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="ax-empty flex flex-col items-center px-4 py-12 text-center">
      <span aria-hidden="true" className="text-5xl leading-none text-[var(--ax-violet)] opacity-45">
        ✦
      </span>
      <h4 className="font-ax-display mt-2.5 mb-1.5 text-[1.8rem] tracking-[0.05em] text-[var(--ax-text)]">
        {title || 'Nothing here yet'}
      </h4>
      <p className="mb-[18px] max-w-md text-[0.9rem] text-[var(--ax-muted)]">
        {message || 'Find something airing or finished in Explore to start tracking.'}
      </p>
      <Link
        href="/explore"
        className="rounded-xl border border-[var(--ax-violet)] px-[22px] py-[11px] font-medium tracking-[0.06em] text-[var(--ax-text)] transition-all hover:border-transparent hover:bg-[linear-gradient(135deg,#7c3aed,#c026d3)] hover:shadow-[0_6px_22px_rgba(192,38,211,0.45)]"
      >
        ✦ Find something in Explore
      </Link>
    </div>
  );
}
