'use client';

import Image from 'next/image';
import { Clock, ExternalLink, Newspaper } from 'lucide-react';
import type { NewsItem } from '@/lib/news/parser';

function relativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function updatedMinutesLabel(iso: string): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin === 0) return 'Updated just now';
  return `Updated ${diffMin} min ago`;
}

function getGradientClass(seed: string): string {
  const gradients = [
    'from-accent-from/30 via-surface to-accent-to/20',
    'from-status-watching/25 via-surface to-accent-from/25',
    'from-accent-to/25 via-surface to-status-plan/20',
  ];
  let sum = 0;
  for (let i = 0; i < seed.length; i++) sum += seed.charCodeAt(i);
  return gradients[sum % gradients.length];
}

export function NewsClient({ items, fetchedAt }: { items: NewsItem[]; fetchedAt: string }) {
  const top10 = items.slice(0, 10);
  const featured = top10[0] ?? null;
  const rest = top10.slice(1, 10);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text">Anime News</h1>
          <p className="text-sm text-muted">Top 10 latest stories from public anime feeds.</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs text-muted tabular-nums">
          <Clock className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          {updatedMinutesLabel(fetchedAt)}
        </span>
      </div>

      {!featured ? (
        <div className="flex min-h-[38vh] flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface p-8 text-center">
          <Newspaper className="mb-3 h-8 w-8 text-muted" aria-hidden="true" />
          <h2 className="font-heading text-lg font-semibold text-text">No stories available</h2>
          <p className="mt-1 text-sm text-muted">Please check back shortly for fresh updates.</p>
        </div>
      ) : (
        <>
          {/* Featured Card */}
          <a
            href={featured.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group relative block overflow-hidden rounded-2xl border border-border bg-surface transition-colors hover:border-accent/60"
          >
            <div className="relative h-64 w-full sm:h-72">
              {featured.imageUrl ? (
                <Image
                  src={featured.imageUrl}
                  alt={featured.title}
                  fill
                  sizes="100vw"
                  className="object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div className={`h-full w-full bg-gradient-to-br ${getGradientClass(featured.id)}`} />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/75 to-transparent" />

              <div className="absolute inset-x-0 bottom-0 space-y-2 p-6">
                <div className="flex items-center gap-2 text-xs">
                  <span className="accent-gradient rounded-full px-2.5 py-0.5 font-semibold text-white">
                    {featured.source}
                  </span>
                  <span className="text-muted tabular-nums">{relativeTime(featured.publishedAt)}</span>
                </div>
                <h2 className="font-heading text-xl font-bold text-text group-hover:text-accent sm:text-2xl">
                  {featured.title}
                </h2>
                {featured.summary && (
                  <p className="line-clamp-2 max-w-3xl text-sm text-muted">{featured.summary}</p>
                )}
              </div>
            </div>
          </a>

          {/* 9 Compact Rows in a 2-Column List */}
          {rest.length > 0 && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {rest.map((item) => (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start gap-3.5 rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-accent/60"
                >
                  <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-elevated">
                    {item.imageUrl ? (
                      <Image
                        src={item.imageUrl}
                        alt={item.title}
                        fill
                        sizes="96px"
                        className="object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className={`h-full w-full bg-gradient-to-br ${getGradientClass(item.id)}`} />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                      <span className="rounded-full border border-border bg-elevated px-2 py-0.5 font-medium text-text">
                        {item.source}
                      </span>
                      <span className="tabular-nums">{relativeTime(item.publishedAt)}</span>
                    </div>
                    <h3 className="line-clamp-2 font-heading text-sm font-semibold text-text group-hover:text-accent">
                      {item.title}
                    </h3>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-accent">
                      Read article
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </span>
                  </div>
                </a>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
