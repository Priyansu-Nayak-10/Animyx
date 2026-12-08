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

export function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&nbsp;/g, ' ');
}

export function normalizeNewsImageUrl(raw: string | undefined, baseUrl: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = decodeEntities(raw).trim();
  if (!trimmed || trimmed.startsWith('data:')) return undefined;
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol === 'http:') {
      resolved.protocol = 'https:';
    }
    if (resolved.protocol !== 'https:') return undefined;
    return resolved.toString();
  } catch {
    return undefined;
  }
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

function extractImageUrl(block: string, articleUrl: string): string | undefined {
  // 1. media:content
  const mediaContent = block.match(/<media:content\b[^>]*\burl=["']([^"']+)["'][^>]*>/i);
  if (mediaContent?.[1]) return normalizeNewsImageUrl(mediaContent[1], articleUrl);

  // 2. media:thumbnail
  const mediaThumb = block.match(/<media:thumbnail\b[^>]*\burl=["']([^"']+)["'][^>]*>/i);
  if (mediaThumb?.[1]) return normalizeNewsImageUrl(mediaThumb[1], articleUrl);

  // 3. enclosure (type="image/*")
  const enclosureMatches = block.match(/<enclosure\b[^>]*>/gi) ?? [];
  for (const enc of enclosureMatches) {
    const isImageType = /\btype=["']image\//i.test(enc);
    const urlMatch = enc.match(/\burl=["']([^"']+)["']/i);
    if (urlMatch?.[1] && (isImageType || /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(urlMatch[1]))) {
      const normalized = normalizeNewsImageUrl(urlMatch[1], articleUrl);
      if (normalized) return normalized;
    }
  }

  // 4. First <img> in content:encoded or description (handles CDATA & escaped HTML)
  const contentEncoded = extractTag(block, ['content:encoded', 'content']);
  const description = extractTag(block, ['description', 'summary']);
  for (const htmlChunk of [contentEncoded, description, block]) {
    if (!htmlChunk) continue;
    const decoded = decodeEntities(unwrapCdata(htmlChunk));
    const imgMatch = decoded.match(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/i);
    if (imgMatch?.[1]) {
      const normalized = normalizeNewsImageUrl(imgMatch[1], articleUrl);
      if (normalized) return normalized;
    }
  }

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
    const imageUrl = extractImageUrl(block, url);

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
