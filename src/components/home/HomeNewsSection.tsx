import Link from 'next/link';
import { ArrowRight, Send } from 'lucide-react';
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

export function HomeNewsSection({ items }: { items: NewsItem[] }) {
  const top3 = items.slice(0, 3);
  const featured = top3[0] ?? null;
  const compact = top3.slice(1, 3);

  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left Block (~70%): Latest News */}
      <div className="space-y-4 rounded-2xl border border-border bg-card p-5 lg:col-span-8">
        <div className="flex items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-accent">
              <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
              LATEST FROM THE INDUSTRY
            </p>
            <h2 className="font-heading text-xl font-bold text-text sm:text-2xl">Latest News</h2>
          </div>

          <Link
            href="/news"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-accent transition-colors hover:text-accent-pink sm:text-sm"
          >
            <span>View all</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {!featured ? (
          <div className="rounded-xl border border-border bg-elevated/50 p-6 text-center text-sm text-muted">
            No recent anime news stories available.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-12">
            {/* Large Featured Story */}
            <a
              href={featured.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative flex min-h-[240px] overflow-hidden rounded-2xl border border-border bg-elevated transition-colors hover:border-accent/60 md:col-span-7"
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

            {/* 2 Smaller Stories Stacked on Right */}
            <div className="flex flex-col justify-between gap-3 md:col-span-5">
              {compact.map((item) => (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex flex-1 items-center gap-3 rounded-2xl border border-border bg-elevated/60 p-3.5 transition-colors hover:border-accent/60"
                >
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-bg">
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
                    <p className="text-[11px] font-medium text-accent">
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
      </div>

      {/* Right Card (~30%): Telegram Alerts Card */}
      <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-accent/35 bg-gradient-to-br from-accent-from/25 via-card to-accent-to/20 p-6 lg:col-span-4">
        {/* Decorative rings */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full border border-accent/20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-6 -right-6 h-24 w-24 rounded-full border border-accent/25"
        />

        <div className="relative z-10 space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">
            ANIMYX ALERTS
          </p>
          <h3 className="font-heading text-xl font-bold leading-snug text-text">
            Connect Telegram, never miss an episode
          </h3>
          <p className="text-xs leading-relaxed text-muted">
            Get instant release, sequel, and season-finale notifications straight to your chat.
          </p>
        </div>

        <div className="relative z-10 pt-5">
          <Link
            href="/profile?tab=settings"
            className="accent-gradient inline-flex min-h-11 items-center gap-2 rounded-[11px] px-5 text-sm font-semibold text-white shadow-md transition-opacity hover:opacity-95"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Connect Telegram</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
