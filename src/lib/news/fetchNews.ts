import { NEWS_SOURCES } from './sources';
import { normalizeNewsImageUrl, parseRssOrAtomXml, type NewsItem } from './parser';

const NEWS_REVALIDATE_SECONDS = 3600; // 1 hour
const MAX_ITEMS = 10;

async function fetchOgImage(articleUrl: string): Promise<string | undefined> {
  try {
    const res = await fetch(articleUrl, {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': 'Animyx/1.0',
      },
      next: { revalidate: NEWS_REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return undefined;
    const html = await res.text();
    const ogMatch =
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["'][^>]*>/i) ??
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["'][^>]*>/i) ??
      html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["'][^>]*>/i);
    return ogMatch?.[1] ? normalizeNewsImageUrl(ogMatch[1], articleUrl) : undefined;
  } catch {
    return undefined;
  }
}

export async function fetchAllAnimeNews(): Promise<{
  items: NewsItem[];
  failedSources: string[];
  fetchedAt: string;
}> {
  const settled = await Promise.allSettled(
    NEWS_SOURCES.map(async (source) => {
      const res = await fetch(source.url, {
        headers: {
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
          'User-Agent': 'Animyx/1.0',
        },
        next: { revalidate: NEWS_REVALIDATE_SECONDS },
      });
      if (!res.ok) throw new Error(`${source.name}: HTTP ${res.status}`);
      const xml = await res.text();
      if (!/<(rss|feed|rdf:RDF)/i.test(xml)) {
        throw new Error(`${source.name}: invalid XML`);
      }
      return parseRssOrAtomXml(xml, source.name);
    }),
  );

  const failedSources: string[] = [];
  const seenUrls = new Set<string>();
  const combined: NewsItem[] = [];

  settled.forEach((result, idx) => {
    if (result.status === 'fulfilled') {
      for (const item of result.value) {
        const key = item.url.replace(/\/$/, '').toLowerCase();
        if (seenUrls.has(key)) continue;
        seenUrls.add(key);
        combined.push(item);
      }
    } else {
      failedSources.push(NEWS_SOURCES[idx]?.name || 'Unknown');
    }
  });

  if (failedSources.length === NEWS_SOURCES.length && combined.length === 0) {
    throw new Error('All anime news feeds failed to load');
  }

  combined.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
  const top10 = combined.slice(0, MAX_ITEMS);

  // Fill missing images via parallel og:image lookup (4s timeout, cached 1h)
  await Promise.allSettled(
    top10.map(async (item) => {
      if (item.imageUrl) return;
      const og = await fetchOgImage(item.url);
      if (og) item.imageUrl = og;
    }),
  );

  return {
    items: top10,
    failedSources,
    fetchedAt: new Date().toISOString(),
  };
}
