export interface NewsItem {
  id: string;
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  summary: string;
  imageUrl?: string;
}

function unwrapCdata(raw: string): string {
  return raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&nbsp;/g, ' ');
}

export function stripHtmlToSummary(raw: string, maxLen = 160): string {
  const plain = decodeEntities(unwrapCdata(raw).replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= maxLen) return plain;
  return `${plain.slice(0, maxLen - 1).trimEnd()}…`;
}

function extractTag(block: string, tagNames: string[]): string {
  for (const tag of tagNames) {
    const escaped = tag.replace(':', '\\:');
    const re = new RegExp(`<${escaped}[^>]*>([\\s\\S]*?)<\\/${escaped}>`, 'i');
    const match = block.match(re);
    if (match?.[1]) return unwrapCdata(match[1]);
  }
  return '';
}

function extractLink(block: string): string {
  const std = extractTag(block, ['link']);
  if (std && /^https?:\/\//i.test(std)) return std.trim();
  const atomMatch = block.match(/<link[^>]+href=["']([^"']+)["'][^>]*>/i);
  if (atomMatch?.[1]) return atomMatch[1].trim();
  return '';
}

function extractImageUrl(block: string): string | undefined {
  const mediaMatch = block.match(/<(?:media:content|media:thumbnail|enclosure)[^>]+url=["'](https?:\/\/[^"']+)["'][^>]*>/i);
  if (mediaMatch?.[1]) return mediaMatch[1];

  const rawDesc = unwrapCdata(block);
  const imgMatch = rawDesc.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["'][^>]*>/i);
  if (imgMatch?.[1]) return imgMatch[1];

  return undefined;
}

export function parseRssOrAtomXml(xml: string, sourceName: string): NewsItem[] {
  const itemMatches = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) ?? [];
  const items: NewsItem[] = [];

  for (const block of itemMatches) {
    const rawTitle = extractTag(block, ['title']);
    const title = decodeEntities(rawTitle.replace(/<[^>]+>/g, '')).trim();
    const url = extractLink(block);
    if (!title || !url) continue;

    const rawDate = extractTag(block, ['pubDate', 'published', 'updated', 'dc:date']);
    const parsedTime = rawDate ? Date.parse(rawDate) : NaN;
    const publishedAt = Number.isFinite(parsedTime) ? new Date(parsedTime).toISOString() : new Date().toISOString();

    const rawSummary = extractTag(block, ['description', 'summary', 'content:encoded', 'content']);
    const summary = stripHtmlToSummary(rawSummary, 160);
    const imageUrl = extractImageUrl(block);

    items.push({
      id: url,
      title,
      source: sourceName,
      url,
      publishedAt,
      summary,
      ...(imageUrl ? { imageUrl } : {}),
    });
  }

  return items;
}
