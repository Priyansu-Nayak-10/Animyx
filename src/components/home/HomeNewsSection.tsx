import Image from 'next/image';
import type { NewsItem } from '@/lib/news/parser';
import { SectionHeader } from './SectionHeader';

function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(
      new Date(iso),
    );
  } catch {
    return '';
  }
}

export function HomeNewsSection({ items }: { items: NewsItem[] }) {
  const top4 = items.slice(0, 4);
  if (top4.length === 0) return null;

  const featured = top4[0];
  const compact = top4.slice(1, 4);

  return (
    <section className="space-y-4">
      <SectionHeader
        title="Anime news"
        subtitle="Headlines in short."
        href="/news"
        linkLabel="More news"
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Featured Left Card */}
        <a
          href={featured.url}
          target="_blank"
          rel="noopener noreferrer"
          className="group relative flex min-h-[220px] overflow-hidden rounded-2xl border border-border bg-surface transition-colors hover:border-accent/60 lg:col-span-7"
        >
          {featured.imageUrl ? (
            <Image
              src={featured.imageUrl}
              alt={featured.title}
              fill
              sizes="(max-width: 1024px) 100vw, 55vw"
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-accent-from/40 via-surface to-accent-to/30" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/75 to-transparent" />
          <div className="relative z-10 mt-auto space-y-1.5 p-5">
            <h3 className="line-clamp-2 font-heading text-lg font-bold text-text group-hover:text-accent sm:text-xl">
              {featured.title}
            </h3>
            <p className="text-xs text-muted">
              {featured.source} · {formatShortDate(featured.publishedAt)}
            </p>
          </div>
        </a>

        {/* 3 Compact Cards on Right */}
        <div className="flex flex-col justify-between gap-3 lg:col-span-5">
          {compact.map((item) => (
            <a
              key={item.id}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex flex-1 flex-col justify-center rounded-2xl border border-border bg-surface px-4 py-3 transition-colors hover:border-accent/60"
            >
              <h3 className="line-clamp-1 font-heading text-sm font-semibold text-text group-hover:text-accent">
                {item.title}
              </h3>
              <p className="mt-1 text-xs text-muted">
                {item.source} · {formatShortDate(item.publishedAt)}
              </p>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
