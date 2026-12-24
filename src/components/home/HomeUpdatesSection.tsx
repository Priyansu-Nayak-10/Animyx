'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ChevronRight } from 'lucide-react';
import type { AnimeUpdateItem } from '@/lib/anilist/features';
import { cn } from '@/lib/utils';

type UpdateFilter = 'all' | 'trailer' | 'new' | 'date';

const FILTER_TABS: Array<{ key: UpdateFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'trailer', label: 'Trailers' },
  { key: 'new', label: 'New' },
  { key: 'date', label: 'Date Changes' },
];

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
  const [filter, setFilter] = useState<UpdateFilter>('all');

  const visibleItems = useMemo(() => {
    const filtered = items.filter((item) => {
      if (filter === 'all') return true;
      if (filter === 'date') return item.type === 'date' || item.type === 'delay';
      return item.type === filter;
    });
    return filtered.slice(0, 4);
  }, [items, filter]);

  return (
    <section aria-labelledby="latest-updates-heading" className="space-y-5">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              id="latest-updates-heading"
              className="font-heading text-xl font-bold text-text sm:text-2xl"
            >
              Latest updates
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent-tint px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase text-accent">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-accent-pink animate-pulse motion-reduce:animate-none"
              />
              LIVE FEED
            </span>
          </div>
          <p className="mt-1 text-xs text-muted sm:text-sm">
            What changed in upcoming and airing anime
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
          <div
            role="tablist"
            aria-label="Filter latest updates"
            className="no-scrollbar inline-flex max-w-full items-center overflow-x-auto rounded-full border border-border bg-card p-1"
          >
            {FILTER_TABS.map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.key)}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                    active
                      ? 'accent-gradient font-semibold text-white shadow-[0_0_14px_rgba(124,58,237,0.4)]'
                      : 'font-medium text-muted hover:text-text',
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <Link
            href="/updates"
            className="group inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-text transition-all hover:border-accent/50 hover:bg-card-hover hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:text-sm"
          >
            <span>View all</span>
            <ArrowRight
              className="h-3.5 w-3.5 text-accent transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>

      {visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted">
          {items.length === 0
            ? 'No recent anime updates available.'
            : 'No updates match this filter right now.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
          {visibleItems.map((item) => {
            const meta = TYPE_META[item.type];
            return (
              <Link
                key={item.id}
                href={`/anime/${item.animeId}`}
                className="ax-shine group relative flex items-center justify-between gap-4 overflow-hidden rounded-2xl border border-border bg-card p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:bg-card-hover hover:shadow-[0_16px_34px_-10px_rgba(0,0,0,0.78),0_0_22px_rgba(124,58,237,0.16)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none motion-reduce:hover:translate-y-0"
              >
                <span
                  aria-hidden="true"
                  className="absolute top-3.5 bottom-3.5 left-0 w-[3px] rounded-r-full opacity-80 transition-opacity group-hover:opacity-100"
                  style={{ backgroundColor: meta.color }}
                />

                <div className="flex min-w-0 items-center gap-3.5 pl-1">
                  <div className="relative h-[70px] w-14 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-elevated shadow-md transition-transform duration-200 group-hover:scale-[1.03] motion-reduce:transform-none">
                    {item.image ? (
                      <Image
                        src={item.image}
                        alt=""
                        fill
                        unoptimized
                        sizes="56px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="accent-gradient flex h-full w-full items-center justify-center font-heading text-base font-bold text-white">
                        {item.title.slice(0, 1)}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    <span
                      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase"
                      style={{
                        color: meta.color,
                        borderColor: `${meta.color}55`,
                        backgroundColor: `${meta.color}1f`,
                      }}
                    >
                      <span aria-hidden="true">{meta.icon}</span>
                      <span>{meta.label}</span>
                    </span>

                    <h3 className="truncate font-heading text-sm font-bold text-text transition-colors group-hover:text-accent sm:text-[15.5px]">
                      {item.title}
                    </h3>

                    <p className="truncate text-xs text-muted">{item.headline}</p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 self-start pt-0.5">
                  <span className="rounded-md border border-border bg-bg/90 px-2 py-0.5 text-[11px] font-medium text-muted tabular-nums transition-colors group-hover:border-accent/35 group-hover:text-accent">
                    {formatAge(item.updatedAt, serverNowSec)}
                  </span>
                  <ChevronRight
                    className="h-3.5 w-3.5 -translate-x-1 text-accent opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100 motion-reduce:transform-none"
                    aria-hidden="true"
                  />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
