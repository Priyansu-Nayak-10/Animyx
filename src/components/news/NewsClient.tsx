'use client';

import { Newspaper } from 'lucide-react';
import type { NewsItem } from '@/lib/news/parser';
import { EmptyState } from '@/components/ui/EmptyState';

function relativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function formatFullDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function updatedMinutesLabel(iso: string): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin === 0) return 'Updated just now';
  return `Updated ${diffMin} min ago`;
}

function truncateSummary(summary: string, maxChars = 100): string {
  const clean = summary.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars - 1).trimEnd()}…`;
}

export function NewsClient({ items, fetchedAt }: { items: NewsItem[]; fetchedAt: string }) {
  const top10 = items.slice(0, 10);
  const featured = top10[0] ?? null;
  const rightStories = top10.slice(1, 4);
  const bottomStories = top10.slice(4, 10);

  return (
    <div className="animate-page-fade space-y-6">
      <div className="space-y-1">
        <h1 className="font-heading text-3xl font-bold text-text sm:text-4xl">Anime news</h1>
        <p className="text-sm text-muted">Latest headlines.</p>
        <p className="text-xs text-muted/80 tabular-nums">{updatedMinutesLabel(fetchedAt)}</p>
      </div>

      {!featured ? (
        <EmptyState
          icon={Newspaper}
          title="No stories available"
          message="Public anime RSS feeds are temporarily quiet. Please check back shortly."
        />
      ) : (
        <div className="space-y-5">
          {/* Top Block: 60% Featured Left + 40% 3 Stacked Right */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <a
              href={featured.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative flex min-h-11 h-[260px] overflow-hidden rounded-[24px] border border-border bg-card transition-transform duration-200 hover:-translate-y-0.5 hover:border-accent/60 focus-visible:outline-2 focus-visible:outline-accent lg:col-span-7 lg:h-[400px]"
            >
              {featured.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={featured.imageUrl}
                  alt={featured.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div className="accent-gradient absolute inset-0 flex items-start justify-end p-6">
                  <span className="rounded-full bg-bg/60 px-3 py-1 text-xs font-semibold text-text backdrop-blur-md">
                    {featured.source}
                  </span>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-bg/95 via-bg/55 to-transparent" />

              <div className="relative z-10 mt-auto space-y-2 p-6 sm:p-8">
                <h2 className="line-clamp-2 font-heading text-xl font-bold leading-snug text-text group-hover:text-accent sm:text-2xl">
                  {featured.title}
                </h2>
                <p className="text-xs text-muted">
                  <span>{featured.source}</span>
                  <span aria-hidden="true"> · </span>
                  <time dateTime={featured.publishedAt} title={formatFullDate(featured.publishedAt)}>
                    {relativeTime(featured.publishedAt)}
                  </time>
                </p>
              </div>
            </a>

            {rightStories.length > 0 && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3 lg:col-span-5 lg:h-[400px] lg:grid-cols-1 lg:grid-rows-3">
                {rightStories.map((story) => (
                  <a
                    key={story.id}
                    href={story.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex min-h-11 items-center gap-3.5 rounded-2xl border border-border bg-card p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/60 focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-elevated">
                      {story.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={story.imageUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="accent-gradient flex h-full w-full items-center justify-center p-1 text-center text-[10px] font-semibold text-white">
                          {story.source.split(' ')[0]}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="line-clamp-2 font-heading text-sm font-bold leading-snug text-text group-hover:text-accent">
                        {story.title}
                      </h3>
                      <p className="mt-1 text-xs text-muted">
                        <span>{story.source}</span>
                        <span aria-hidden="true"> · </span>
                        <time dateTime={story.publishedAt} title={formatFullDate(story.publishedAt)}>
                          {relativeTime(story.publishedAt)}
                        </time>
                      </p>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Bottom 3-Column Grid (Stories 5–10) */}
          {bottomStories.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {bottomStories.map((story) => (
                <a
                  key={story.id}
                  href={story.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex min-h-11 flex-col justify-between rounded-2xl border border-border bg-card p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/60 focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <div className="space-y-2">
                    <h3 className="line-clamp-2 font-heading text-sm font-bold leading-snug text-text group-hover:text-accent">
                      {story.title}
                    </h3>
                    {story.summary && (
                      <p className="line-clamp-2 text-xs leading-relaxed text-muted">
                        {truncateSummary(story.summary, 100)}
                      </p>
                    )}
                  </div>
                  <p className="mt-3 text-[11px] text-muted/80">
                    <span>{story.source}</span>
                    <span aria-hidden="true"> · </span>
                    <time dateTime={story.publishedAt} title={formatFullDate(story.publishedAt)}>
                      {relativeTime(story.publishedAt)}
                    </time>
                  </p>
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
