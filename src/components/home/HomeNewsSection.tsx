import { ArrowRight } from 'lucide-react';
import type { NewsItem } from '@/lib/news/parser';
import { SectionHeader } from './SectionHeader';

function relativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function HomeNewsSection({ items }: { items: NewsItem[] }) {
  const top5 = items.slice(0, 5);
  const featured = top5[0] ?? null;
  const compact = top5.slice(1, 5);

  return (
    <section className="space-y-4">
      <SectionHeader
        title="Latest news"
        subtitle="Stories open the source site in a new tab"
        href="/news"
        linkLabel="View all"
      />

      {!featured ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted">
          No recent anime news stories available.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
          {/* Left: 1 Large Featured Story */}
          <a
            href={featured.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group relative flex min-h-[248px] overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-accent/60 focus-visible:outline-2 focus-visible:outline-accent lg:col-span-6"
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
              <div className="accent-gradient absolute inset-0" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/75 to-transparent" />
            <div className="relative z-10 mt-auto space-y-2 p-5">
              <p className="text-xs font-semibold text-accent">
                {featured.source} · {relativeTime(featured.publishedAt)}
              </p>
              <h3 className="line-clamp-2 font-heading text-lg font-bold leading-snug text-text group-hover:text-accent">
                {featured.title}
              </h3>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-text/90 group-hover:text-accent">
                Read full story
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>
          </a>

          {/* Right: 2x2 Grid of 4 Compact Stories */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:col-span-6">
            {compact.map((item) => (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex min-h-[116px] items-center gap-3.5 rounded-2xl border border-border bg-card p-3.5 transition-colors hover:border-accent/60 focus-visible:outline-2 focus-visible:outline-accent"
              >
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-elevated">
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.imageUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="accent-gradient flex h-full w-full items-center justify-center p-1 text-center text-[10px] font-semibold text-white">
                      {item.source.split(' ')[0]}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="truncate text-[11px] font-medium text-accent">
                    {item.source} · {relativeTime(item.publishedAt)}
                  </p>
                  <h3 className="line-clamp-2 font-heading text-xs font-semibold leading-snug text-text group-hover:text-accent sm:text-sm">
                    {item.title}
                  </h3>
                </div>
              </a>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
