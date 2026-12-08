'use client';

import Link from 'next/link';
import { SectionHeader } from './SectionHeader';

const ALERTS_ENABLED = process.env.NEXT_PUBLIC_ALERTS_ENABLED === 'true';

export interface HomeAlertPreviewItem {
  id: string;
  anilistId: number;
  title: string;
  subtitle: string;
  kind: 'episode' | 'season' | 'finished';
}

export function HomeLatestAlerts({
  items = [],
  onMarkWatched,
}: {
  items?: HomeAlertPreviewItem[];
  onMarkWatched?: (anilistId: number) => void;
}) {
  if (!ALERTS_ENABLED) return null;

  return (
    <section className="space-y-4">
      <SectionHeader
        title="Your latest alerts"
        subtitle="Wishlist and library updates."
        href="/alerts"
        linkLabel="All alerts"
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {items.slice(0, 3).map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <p className="truncate text-sm font-semibold text-text">{item.title}</p>
              <p className="text-xs text-muted">{item.subtitle}</p>
            </div>

            {item.kind === 'episode' ? (
              <button
                type="button"
                onClick={() => onMarkWatched?.(item.anilistId)}
                className="accent-gradient min-h-11 shrink-0 rounded-xl px-3.5 text-xs font-semibold text-white cursor-pointer"
              >
                Mark watched
              </button>
            ) : (
              <Link
                href={`/anime/${item.anilistId}`}
                className="accent-gradient inline-flex min-h-11 shrink-0 items-center rounded-xl px-3.5 text-xs font-semibold text-white"
              >
                Open
              </Link>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
