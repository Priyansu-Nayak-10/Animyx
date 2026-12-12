import Image from 'next/image';
import Link from 'next/link';
import type { AnimeUpdateItem } from '@/lib/anilist/features';
import { SectionHeader } from './SectionHeader';

const TYPE_META: Record<
  AnimeUpdateItem['type'],
  { label: string; color: string; icon: string }
> = {
  new: { label: 'NEW', color: '#c4b5fd', icon: '✦' },
  date: { label: 'DATE CHANGE', color: '#fbbf24', icon: '⇄' },
  delay: { label: 'DELAY', color: '#fb7185', icon: '◷' },
  trailer: { label: 'TRAILER', color: '#e879f9', icon: '▶' },
};

function formatAge(updatedAtSec: number, nowSec: number): string {
  const diffSec = Math.max(0, nowSec - updatedAtSec);
  if (diffSec < 60) return 'now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

export function HomeUpdatesSection({
  items,
  serverNowSec,
}: {
  items: AnimeUpdateItem[];
  serverNowSec: number;
}) {
  const top4 = items.slice(0, 4);

  return (
    <section className="space-y-4">
      <SectionHeader
        title="Latest updates"
        subtitle="What changed in upcoming and airing anime"
        href="/updates"
        linkLabel="View all"
      />

      {top4.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted">
          No recent anime updates available.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {top4.map((item) => {
            const meta = TYPE_META[item.type];
            return (
              <Link
                key={item.id}
                href={`/anime/${item.animeId}`}
                className="ax-shine group flex items-center gap-3.5 rounded-2xl border border-border bg-card p-3.5 transition-colors hover:border-accent/60 focus-visible:outline-2 focus-visible:outline-accent"
              >
                <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-xl bg-elevated">
                  {item.image ? (
                    <Image
                      src={item.image}
                      alt=""
                      fill
                      unoptimized
                      sizes="48px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="accent-gradient flex h-full w-full items-center justify-center font-heading text-base font-bold text-white">
                      {item.title.slice(0, 1)}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1 rounded-full border px-2 py-[1px] text-[10px] font-semibold tracking-wider"
                      style={{
                        color: meta.color,
                        borderColor: `${meta.color}66`,
                        backgroundColor: `${meta.color}22`,
                      }}
                    >
                      <span aria-hidden="true">{meta.icon}</span>
                      <span>{meta.label}</span>
                    </span>
                    <span className="text-[11px] text-muted tabular-nums">
                      {formatAge(item.updatedAt, serverNowSec)}
                    </span>
                  </div>
                  <h3 className="truncate font-heading text-sm font-semibold text-text group-hover:text-accent">
                    {item.title}
                  </h3>
                  <p className="truncate text-xs text-muted">{item.headline}</p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
