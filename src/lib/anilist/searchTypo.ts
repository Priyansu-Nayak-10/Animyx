import { unstable_cache } from 'next/cache';
import { searchReleasedAnime, type DiscoverParams } from './client';
import type { AniListPageInfo, Anime } from './types';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[n];
}

function similarity(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshteinDistance(a, b) / maxLen;
}

function normalizeForMatch(str: string): string {
  return str
    .toLowerCase()
    .replace(/[:\-_.,!?'"()[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface TitleDictionary {
  titles: Array<{ raw: string; norm: string }>;
  words: string[];
}

async function fetchPopularTitlesPage(page: number): Promise<string[]> {
  const query = `
    query PopularTitles($page: Int) {
      Page(page: $page, perPage: 50) {
        media(type: ANIME, isAdult: false, sort: POPULARITY_DESC) {
          title {
            english
            romaji
          }
          synonyms
        }
      }
    }
  `;

  const res = await fetch(ANILIST_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables: { page } }),
  });
  if (!res.ok) return [];
  const json = (await res.json()) as {
    data?: {
      Page?: {
        media?: Array<{
          title?: { english?: string | null; romaji?: string | null } | null;
          synonyms?: string[] | null;
        }>;
      };
    };
  };

  const out: string[] = [];
  for (const m of json.data?.Page?.media ?? []) {
    if (m.title?.english) out.push(m.title.english);
    if (m.title?.romaji) out.push(m.title.romaji);
    for (const syn of m.synonyms ?? []) {
      if (syn && /^[a-zA-Z0-9\s:.'\-!?&]+$/.test(syn)) {
        out.push(syn);
      }
    }
  }
  return out;
}

const getCachedPopularDictionary = unstable_cache(
  async (): Promise<TitleDictionary> => {
    const rawTitles: string[] = [];
    // Fetch 10 pages = 500 most popular anime titles & synonyms
    for (let page = 1; page <= 10; page++) {
      const list = await fetchPopularTitlesPage(page).catch(() => []);
      rawTitles.push(...list);
    }

    const titleMap = new Map<string, string>();
    const wordSet = new Set<string>();

    for (const raw of rawTitles) {
      const clean = raw.trim();
      if (!clean) continue;
      const norm = normalizeForMatch(clean);
      if (norm.length >= 3 && !titleMap.has(norm)) {
        titleMap.set(norm, clean);
      }
      for (const w of norm.split(' ')) {
        if (w.length >= 3) wordSet.add(w);
      }
    }

    return {
      titles: Array.from(titleMap.entries()).map(([norm, raw]) => ({ norm, raw })),
      words: Array.from(wordSet),
    };
  },
  ['anilist-popular-title-dictionary-v1'],
  { revalidate: 86400 },
);

export async function findTypoCorrection(query: string): Promise<string | null> {
  const normQuery = normalizeForMatch(query);
  if (normQuery.length < 3) return null;

  const dict = await getCachedPopularDictionary();
  if (dict.titles.length === 0) return null;

  // 1. Try matching full query against popular titles & synonyms
  let bestTitle: { raw: string; score: number } | null = null;
  for (const t of dict.titles) {
    if (Math.abs(t.norm.length - normQuery.length) > Math.ceil(normQuery.length * 0.45)) {
      continue;
    }
    const score = similarity(normQuery, t.norm);
    if (score >= 0.78 && (!bestTitle || score > bestTitle.score)) {
      bestTitle = { raw: t.raw, score };
    }
  }
  if (bestTitle && normalizeForMatch(bestTitle.raw) !== normQuery) {
    return bestTitle.raw;
  }

  // 2. Fallback: word-by-word correction against popular title words
  const inputWords = normQuery.split(' ').filter(Boolean);
  let changed = false;
  const correctedWords = inputWords.map((word) => {
    if (word.length < 3) return word;
    if (dict.words.includes(word)) return word;
    let bestWord: { word: string; score: number } | null = null;
    for (const candidate of dict.words) {
      if (Math.abs(candidate.length - word.length) > 2) continue;
      const score = similarity(word, candidate);
      if (score >= 0.78 && (!bestWord || score > bestWord.score)) {
        bestWord = { word: candidate, score };
      }
    }
    if (bestWord) {
      changed = true;
      return bestWord.word;
    }
    return word;
  });

  if (!changed) return null;
  const joined = correctedWords.join(' ');
  return joined !== normQuery ? joined : null;
}

export async function searchReleasedAnimeWithCorrection(
  params: DiscoverParams,
  allowCorrection = true,
): Promise<{
  data: Anime[];
  pagination: AniListPageInfo;
  corrected?: boolean;
  correctedQuery?: string;
  originalQuery?: string;
}> {
  const result = await searchReleasedAnime(params);
  const q = params.q?.trim() ?? '';

  if (!allowCorrection || q.length < 3 || result.data.length > 0) {
    return result;
  }

  const corrected = await findTypoCorrection(q);
  if (!corrected || corrected.toLowerCase() === q.toLowerCase()) {
    return result;
  }

  const retryResult = await searchReleasedAnime({
    ...params,
    q: corrected,
  });

  if (retryResult.data.length === 0) {
    return result;
  }

  return {
    ...retryResult,
    corrected: true,
    correctedQuery: corrected,
    originalQuery: q,
  };
}
