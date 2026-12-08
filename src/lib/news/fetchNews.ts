import { NEWS_SOURCES } from './sources';
import { parseRssOrAtomXml, type NewsItem } from './parser';

const NEWS_REVALIDATE_SECONDS = 3600; // 1 hour
const MAX_ITEMS = 10;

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

  return {
    items: combined.slice(0, MAX_ITEMS),
    failedSources,
    fetchedAt: new Date().toISOString(),
  };
}
