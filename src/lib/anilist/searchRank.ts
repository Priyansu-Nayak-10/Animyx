import type { Anime } from './types';

export interface PopularIndexEntry {
  anime: Anime;
  searchNames: string[];
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[:\-_.,!?'"()[\]/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreTitleAgainstQuery(
  rawTitle: string,
  normQuery: string,
  queryWords: string[],
): number {
  const normTitle = normalizeText(rawTitle);
  if (!normTitle) return 0;

  if (normTitle === normQuery) return 1000;
  if (normTitle.startsWith(`${normQuery} `)) return 900;
  if (normTitle.startsWith(normQuery)) return 850;
  if (normTitle.includes(` ${normQuery} `) || normTitle.endsWith(` ${normQuery}`)) {
    return 780;
  }
  if (normTitle.includes(normQuery)) return 720;

  const titleWords = normTitle.split(' ').filter(Boolean);

  if (queryWords.length > 1) {
    let searchIdx = 0;
    let allInOrder = true;
    for (const qw of queryWords) {
      let found = false;
      while (searchIdx < titleWords.length) {
        if (titleWords[searchIdx].startsWith(qw)) {
          found = true;
          searchIdx += 1;
          break;
        }
        searchIdx += 1;
      }
      if (!found) {
        allInOrder = false;
        break;
      }
    }
    if (allInOrder) return 650;

    const allAnywhere = queryWords.every((qw) =>
      titleWords.some((tw) => tw.startsWith(qw) || tw.includes(qw)),
    );
    if (allAnywhere) return 580;

    return 0;
  }

  if (titleWords.some((tw) => tw.startsWith(normQuery))) return 520;
  if (normTitle.includes(normQuery)) return 440;

  return 0;
}

/**
 * Ranks and filters anime search results so autocomplete suggestions
 * prioritize exact, prefix, phrase, and multi-word matches while excluding
 * unrelated noise.
 */
export function rankSearchResults(
  items: Anime[],
  rawQuery: string,
  limit = 8,
  popularIndex: PopularIndexEntry[] = [],
): Anime[] {
  const normQuery = normalizeText(rawQuery);
  if (!normQuery) return [];

  const queryWords = normQuery.split(' ').filter(Boolean);

  const mergedMap = new Map<number, { item: Anime; extraNames: string[]; sourceIdx: number }>();
  items.forEach((item, idx) => {
    mergedMap.set(item.id, { item, extraNames: [], sourceIdx: idx });
  });

  popularIndex.forEach((entry, pIdx) => {
    const existing = mergedMap.get(entry.anime.id);
    if (existing) {
      existing.extraNames.push(...entry.searchNames);
    } else {
      mergedMap.set(entry.anime.id, {
        item: entry.anime,
        extraNames: entry.searchNames,
        sourceIdx: 1000 + pIdx,
      });
    }
  });

  const scored = Array.from(mergedMap.values())
    .map(({ item, extraNames, sourceIdx }) => {
      const candidates = [item.title, item.titleRomaji, ...extraNames].filter(Boolean);
      let matchScore = 0;
      for (const c of candidates) {
        const s = scoreTitleAgainstQuery(c, normQuery, queryWords);
        if (s > matchScore) matchScore = s;
      }
      return { item, matchScore, sourceIdx };
    })
    .filter((entry) => entry.matchScore > 0);

  const hasStrongMatch = scored.some((e) => e.matchScore >= 580);
  const filtered =
    queryWords.length > 1 && hasStrongMatch
      ? scored.filter((e) => e.matchScore >= 580)
      : scored;

  filtered.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    const scoreA = a.item.score ?? 0;
    const scoreB = b.item.score ?? 0;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return a.sourceIdx - b.sourceIdx;
  });

  return filtered.slice(0, limit).map((e) => e.item);
}
