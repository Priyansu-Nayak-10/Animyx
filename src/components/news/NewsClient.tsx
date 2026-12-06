'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import { ExternalLink, Newspaper, Sparkles } from 'lucide-react';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { matchesNewsCategory, NEWS_CATEGORIES, type NewsCategory } from '@/lib/news/categories';
import type { NewsItem } from '@/lib/news/parser';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 12;

function relativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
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

export function NewsClient({ items }: { items: NewsItem[] }) {
  const { user, entries, wishlist } = useLibrary();
  const [category, setCategory] = useState<NewsCategory>('All');
  const [forYourAnime, setForYourAnime] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const userTitles = useMemo(() => {
    const titles: string[] = [];
    for (const e of entries.values()) {
      if (e.title && e.title.length >= 3) titles.push(e.title.toLowerCase());
    }
    for (const w of wishlist.values()) {
      if (w.title && w.title.length >= 3) titles.push(w.title.toLowerCase());
    }
    return [...new Set(titles)];
  }, [entries, wishlist]);

  const showForYouToggle = Boolean(user && userTitles.length > 0);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (!matchesNewsCategory(item, category)) return false;
      if (forYourAnime && userTitles.length > 0) {
        const haystack = `${item.title} ${item.summary}`.toLowerCase();
        return userTitles.some((t) => haystack.includes(t));
      }
      return true;
    });
  }, [items, category, forYourAnime, userTitles]);

  const featured = useMemo(() => {
    if (filtered.length === 0) return null;
    return filtered.find((i) => Boolean(i.imageUrl)) ?? filtered[0];
  }, [filtered]);

  const gridItems = useMemo(() => {
    const rest = featured ? filtered.filter((i) => i.id !== featured.id) : filtered;
    return rest.slice(0, visibleCount);
  }, [filtered, featured, visibleCount]);

  const totalRest = featured ? Math.max(0, filtered.length - 1) : filtered.length;
  const hasMore = visibleCount < totalRest;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text">Anime News</h1>
          <p className="text-sm text-muted">Latest announcements and updates from public anime feeds.</p>
        </div>

        {showForYouToggle && (
          <button
            type="button"
            aria-pressed={forYourAnime}
            onClick={() => {
              setForYourAnime((v) => !v);
              setVisibleCount(PAGE_SIZE);
            }}
            className={cn(
              'inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-xs font-semibold transition-colors cursor-pointer',
              forYourAnime
                ? 'accent-gradient border-transparent text-white shadow-md'
                : 'border-border bg-surface text-muted hover:text-text',
            )}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            For your anime
          </button>
        )}
      </div>

      {/* Category Chips */}
      <div role="tablist" aria-label="News categories" className="flex gap-2 overflow-x-auto pb-1">
        {NEWS_CATEGORIES.map((cat) => {
          const active = cat === category;
          return (
            <button
              key={cat}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => {
                setCategory(cat);
                setVisibleCount(PAGE_SIZE);
              }}
              className={cn(
                'min-h-11 shrink-0 rounded-xl border px-4 text-xs font-medium transition-colors cursor-pointer',
                active
                  ? 'accent-gradient border-transparent text-white shadow-md'
                  : 'border-border bg-surface text-muted hover:text-text',
              )}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="flex min-h-[38vh] flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface p-8 text-center">
          <Newspaper className="mb-3 h-8 w-8 text-muted" aria-hidden="true" />
          <h2 className="font-heading text-lg font-semibold text-text">No matching news</h2>
          <p className="mt-1 text-sm text-muted">
            {forYourAnime
              ? 'None of the recent headlines mention your tracked anime.'
              : 'Try selecting another category.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory('All');
              setForYourAnime(false);
            }}
            className="mt-4 min-h-11 rounded-xl border border-border bg-elevated px-4 text-sm font-medium text-text cursor-pointer"
          >
            Show all news
          </button>
        </div>
      ) : (
        <>
          {/* Featured Card */}
          {featured && (
            <a
              href={featured.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative block overflow-hidden rounded-2xl border border-border bg-surface transition-colors hover:border-accent/60"
            >
              <div className="relative min-h-[260px] w-full sm:min-h-[300px]">
                {featured.imageUrl ? (
                  <Image
                    src={featured.imageUrl}
                    alt={featured.title}
                    fill
                    unoptimized
                    sizes="100vw"
                    className="object-cover opacity-55 transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className={`absolute inset-0 bg-gradient-to-br ${getGradientClass(featured.title)}`} />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/80 to-transparent" />

                <div className="relative z-10 flex min-h-[260px] flex-col justify-end gap-3 p-6 sm:min-h-[300px] sm:p-8">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="accent-gradient rounded-full px-3 py-1 font-semibold text-white">
                      Featured
                    </span>
                    <span className="rounded-full border border-border bg-elevated/90 px-3 py-1 font-medium text-accent">
                      {featured.source}
                    </span>
                    <span className="text-muted">{relativeTime(featured.publishedAt)}</span>
                  </div>

                  <h2 className="max-w-3xl font-heading text-xl font-bold leading-snug text-text group-hover:text-accent sm:text-2xl">
                    {featured.title}
                  </h2>

                  {featured.summary && (
                    <p className="line-clamp-2 max-w-2xl text-sm text-muted">{featured.summary}</p>
                  )}

                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                    Read article <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </a>
          )}

          {/* 3-Column News Grid */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {gridItems.map((item) => (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-surface transition-colors hover:border-accent/60"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-elevated">
                  {item.imageUrl ? (
                    <Image
                      src={item.imageUrl}
                      alt={item.title}
                      fill
                      unoptimized
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div
                      className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${getGradientClass(item.title)}`}
                    >
                      <Newspaper className="h-8 w-8 text-muted/60" aria-hidden="true" />
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="rounded-full border border-border bg-elevated px-2.5 py-0.5 font-medium text-accent">
                        {item.source}
                      </span>
                      <span className="text-muted">{relativeTime(item.publishedAt)}</span>
                    </div>

                    <h3 className="line-clamp-2 font-heading text-base font-semibold leading-snug text-text group-hover:text-accent">
                      {item.title}
                    </h3>

                    {item.summary && (
                      <p className="line-clamp-3 text-xs leading-relaxed text-muted">{item.summary}</p>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-medium text-accent">
                    Read on {item.source} <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </span>
                </div>
              </a>
            ))}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                className="min-h-11 rounded-xl border border-border bg-elevated px-6 text-sm font-semibold text-text hover:border-accent/50 cursor-pointer"
              >
                Load more
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
