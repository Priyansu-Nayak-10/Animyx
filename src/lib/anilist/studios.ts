import { anilistQuery } from './client';
import type { AniListMediaStatus, Anime, FuzzyDate } from './types';

export type CreatorRoleFilter = 'all' | 'voice' | 'manga' | 'director';
export type EntityWorkSort = 'new' | 'top' | 'popular';

export interface EntityWorkItem extends Anime {
  popularity: number | null;
  characterNames: string[];
}

export interface StudioOrCreatorItem {
  id: number;
  name: string;
  nativeName?: string | null;
  image?: string | null;
  favourites: number;
  subtitle: string;
  occupations: string[];
  works: EntityWorkItem[];
  isFinished?: boolean;
  isCompleteList?: boolean;
  totalWorks?: number;
  isStale?: boolean;
  hasMoreToLoad?: boolean;
}

export interface RawEntityMediaNode {
  id: number;
  type?: string | null;
  isAdult?: boolean | null;
  title?: { english?: string | null; romaji?: string | null } | null;
  coverImage?: { extraLarge?: string | null; large?: string | null } | null;
  format?: string | null;
  episodes?: number | null;
  duration?: number | null;
  status?: string | null;
  season?: string | null;
  seasonYear?: number | null;
  startDate?: FuzzyDate | null;
  averageScore?: number | null;
  popularity?: number | null;
  genres?: string[] | null;
}

export function classifyCreatorOccupations(occupations: string[]): {
  isVoice: boolean;
  isManga: boolean;
  isDirector: boolean;
} {
  const joined = occupations.join(' | ');
  return {
    isVoice: /voice\s*(actor|actress)|seiyuu/i.test(joined),
    isManga: /manga|mangaka|original\s*creator|author|illustrator/i.test(joined),
    isDirector: /director/i.test(joined),
  };
}

export function matchesCreatorFilter(
  occupations: string[],
  filter: CreatorRoleFilter,
): boolean {
  if (filter === 'all') return true;
  const flags = classifyCreatorOccupations(occupations);
  if (filter === 'voice') return flags.isVoice;
  if (filter === 'manga') return flags.isManga;
  if (filter === 'director') return flags.isDirector;
  return true;
}

export function isVoiceActorPrimary(occupations: string[]): boolean {
  return classifyCreatorOccupations(occupations).isVoice;
}

export function toEntityWorkItem(
  m: RawEntityMediaNode,
  characterNames: string[] = [],
): EntityWorkItem {
  const title = m.title?.english || m.title?.romaji || `Anime #${m.id}`;
  const startDate: FuzzyDate | null = m.startDate
    ? {
        year: m.startDate.year ?? null,
        month: m.startDate.month ?? null,
        day: m.startDate.day ?? null,
      }
    : null;
  const year = m.seasonYear ?? startDate?.year ?? null;

  return {
    id: m.id,
    malId: null,
    title,
    titleRomaji: m.title?.romaji || title,
    image: m.coverImage?.large || m.coverImage?.extraLarge || '',
    banner: null,
    synopsis: '',
    score:
      typeof m.averageScore === 'number'
        ? Number((m.averageScore / 10).toFixed(1))
        : null,
    format: m.format || 'TV',
    episodes: m.episodes ?? null,
    duration: m.duration ?? null,
    status:
      m.status === 'RELEASING'
        ? 'Airing'
        : m.status === 'NOT_YET_RELEASED'
          ? 'Not yet aired'
          : 'Finished',
    rawStatus: (m.status as AniListMediaStatus | null) ?? null,
    season: m.season ?? null,
    year,
    startDate,
    genres: m.genres ?? [],
    studios: [],
    nextEpisode: null,
    popularity: typeof m.popularity === 'number' ? m.popularity : null,
    characterNames,
  };
}

export function mergeEntityWorks(
  inputs: Array<{ media: RawEntityMediaNode; characterNames?: string[] }>,
): EntityWorkItem[] {
  const map = new Map<number, EntityWorkItem>();

  for (const item of inputs) {
    const m = item.media;
    if (!m || !m.id) continue;
    if (m.type && m.type !== 'ANIME') continue;
    if (m.isAdult) continue;

    const cleanNames = (item.characterNames ?? [])
      .map((n) => n.trim())
      .filter(Boolean);

    const existing = map.get(m.id);
    if (!existing) {
      const uniqueNames: string[] = [];
      for (const name of cleanNames) {
        if (!uniqueNames.some((u) => u.toLowerCase() === name.toLowerCase())) {
          uniqueNames.push(name);
        }
      }
      map.set(m.id, toEntityWorkItem(m, uniqueNames));
      continue;
    }

    for (const name of cleanNames) {
      if (
        !existing.characterNames.some(
          (u) => u.toLowerCase() === name.toLowerCase(),
        )
      ) {
        existing.characterNames.push(name);
      }
    }
  }

  return Array.from(map.values());
}

export function isUpcomingWork(work: Pick<Anime, 'rawStatus' | 'year'>): boolean {
  return work.rawStatus === 'NOT_YET_RELEASED' || !work.year;
}

export function canAddWorkToLibrary(
  entries: ReadonlyMap<number, unknown>,
  animeId: number,
): boolean {
  return !entries.has(animeId);
}

function getReleaseSortKey(work: EntityWorkItem): number {
  const y = work.startDate?.year ?? work.year;
  if (!y) {
    return work.rawStatus === 'NOT_YET_RELEASED' ? Number.MAX_SAFE_INTEGER : -1;
  }
  const m = work.startDate?.month ?? 1;
  const d = work.startDate?.day ?? 1;
  return y * 10000 + m * 100 + d;
}

export function sortEntityWorks(
  works: EntityWorkItem[],
  sortBy: EntityWorkSort,
): EntityWorkItem[] {
  const copy = [...works];
  copy.sort((a, b) => {
    if (sortBy === 'top') {
      const scoreDiff = (b.score ?? -1) - (a.score ?? -1);
      if (scoreDiff !== 0) return scoreDiff;
      const popDiff = (b.popularity ?? -1) - (a.popularity ?? -1);
      if (popDiff !== 0) return popDiff;
      return (b.year ?? 0) - (a.year ?? 0);
    }

    if (sortBy === 'popular') {
      const popDiff = (b.popularity ?? -1) - (a.popularity ?? -1);
      if (popDiff !== 0) return popDiff;
      const scoreDiff = (b.score ?? -1) - (a.score ?? -1);
      if (scoreDiff !== 0) return scoreDiff;
      return (b.year ?? 0) - (a.year ?? 0);
    }

    // 'new' (Newest)
    const dateDiff = getReleaseSortKey(b) - getReleaseSortKey(a);
    if (dateDiff !== 0) return dateDiff;
    const popDiff = (b.popularity ?? -1) - (a.popularity ?? -1);
    if (popDiff !== 0) return popDiff;
    return b.id - a.id;
  });
  return copy;
}

export const MAX_ENTITY_PAGES = 6;
const ENTITY_PER_PAGE = 50;
const ENTITY_REVALIDATE_SEC = 21600; // 6 hours

const STUDIO_MEDIA_QUERY = `
  query StudioFullMedia($id: Int!, $page: Int!, $perPage: Int!) {
    Studio(id: $id) {
      id
      media(sort: POPULARITY_DESC, page: $page, perPage: $perPage, isMain: true) {
        pageInfo {
          hasNextPage
          total
        }
        nodes {
          id
          isAdult
          title { english romaji }
          coverImage { large }
          format
          episodes
          duration
          status
          season
          seasonYear
          startDate { year month day }
          averageScore
          popularity
          genres
        }
      }
    }
  }
`;

const STAFF_CHARACTER_MEDIA_QUERY = `
  query StaffCharacterMedia($id: Int!, $page: Int!, $perPage: Int!) {
    Staff(id: $id) {
      id
      characterMedia(sort: POPULARITY_DESC, page: $page, perPage: $perPage) {
        pageInfo {
          hasNextPage
          total
        }
        edges {
          characterRole
          characters {
            id
            name { full }
          }
          node {
            id
            type
            isAdult
            title { english romaji }
            coverImage { large }
            format
            episodes
            duration
            status
            season
            seasonYear
            startDate { year month day }
            averageScore
            popularity
            genres
          }
        }
      }
    }
  }
`;

const STAFF_MEDIA_QUERY = `
  query StaffProductionMedia($id: Int!, $page: Int!, $perPage: Int!) {
    Staff(id: $id) {
      id
      staffMedia(sort: POPULARITY_DESC, type: ANIME, page: $page, perPage: $perPage) {
        pageInfo {
          hasNextPage
          total
        }
        nodes {
          id
          type
          isAdult
          title { english romaji }
          coverImage { large }
          format
          episodes
          duration
          status
          season
          seasonYear
          startDate { year month day }
          averageScore
          popularity
          genres
        }
      }
    }
  }
`;

export type EntityWorksSource = 'studio' | 'character' | 'staff';

export function mergeEntityWorkItems(
  existing: EntityWorkItem[],
  incoming: EntityWorkItem[],
): EntityWorkItem[] {
  const map = new Map<number, EntityWorkItem>();
  for (const item of existing) {
    map.set(item.id, {
      ...item,
      characterNames: [...item.characterNames],
    });
  }
  for (const item of incoming) {
    const prev = map.get(item.id);
    if (!prev) {
      map.set(item.id, {
        ...item,
        characterNames: [...item.characterNames],
      });
      continue;
    }
    for (const name of item.characterNames) {
      const clean = name.trim();
      if (
        clean &&
        !prev.characterNames.some((u) => u.toLowerCase() === clean.toLowerCase())
      ) {
        prev.characterNames.push(clean);
      }
    }
  }
  return Array.from(map.values());
}

export async function fetchSingleEntityWorksPage(params: {
  source: EntityWorksSource;
  id: number;
  page: number;
}): Promise<{
  works: EntityWorkItem[];
  hasNextPage: boolean;
  total: number;
}> {
  const { source, id, page } = params;

  if (source === 'studio') {
    const data = await anilistQuery<{
      Studio?: {
        media?: {
          pageInfo?: { hasNextPage?: boolean; total?: number } | null;
          nodes?: RawEntityMediaNode[] | null;
        } | null;
      } | null;
    }>(
      'StudioFullMedia',
      STUDIO_MEDIA_QUERY,
      { id, page, perPage: ENTITY_PER_PAGE },
      ENTITY_REVALIDATE_SEC,
      { retries: 0 },
    );
    const conn = data.Studio?.media;
    const works = mergeEntityWorks((conn?.nodes ?? []).map((media) => ({ media })));
    return {
      works,
      hasNextPage: Boolean(conn?.pageInfo?.hasNextPage),
      total: conn?.pageInfo?.total ?? works.length,
    };
  }

  if (source === 'character') {
    const data = await anilistQuery<{
      Staff?: {
        characterMedia?: {
          pageInfo?: { hasNextPage?: boolean; total?: number } | null;
          edges?: Array<{
            characters?: Array<{ name?: { full?: string | null } | null } | null> | null;
            node?: RawEntityMediaNode | null;
          }> | null;
        } | null;
      } | null;
    }>(
      'StaffCharacterMedia',
      STAFF_CHARACTER_MEDIA_QUERY,
      { id, page, perPage: ENTITY_PER_PAGE },
      ENTITY_REVALIDATE_SEC,
      { retries: 0 },
    );
    const conn = data.Staff?.characterMedia;
    const rawItems: Array<{ media: RawEntityMediaNode; characterNames?: string[] }> = [];
    for (const edge of conn?.edges ?? []) {
      if (!edge.node) continue;
      const charNames = (edge.characters ?? [])
        .map((c) => c?.name?.full?.trim() || '')
        .filter(Boolean);
      rawItems.push({ media: edge.node, characterNames: charNames });
    }
    const works = mergeEntityWorks(rawItems);
    return {
      works,
      hasNextPage: Boolean(conn?.pageInfo?.hasNextPage),
      total: conn?.pageInfo?.total ?? works.length,
    };
  }

  const data = await anilistQuery<{
    Staff?: {
      staffMedia?: {
        pageInfo?: { hasNextPage?: boolean; total?: number } | null;
        nodes?: RawEntityMediaNode[] | null;
      } | null;
    } | null;
  }>(
    'StaffProductionMedia',
    STAFF_MEDIA_QUERY,
    { id, page, perPage: ENTITY_PER_PAGE },
    ENTITY_REVALIDATE_SEC,
    { retries: 0 },
  );
  const conn = data.Staff?.staffMedia;
  const works = mergeEntityWorks((conn?.nodes ?? []).map((media) => ({ media })));
  return {
    works,
    hasNextPage: Boolean(conn?.pageInfo?.hasNextPage),
    total: conn?.pageInfo?.total ?? works.length,
  };
}

export async function fetchFullEntityWorks(params: {
  kind: 'studios' | 'creators';
  id: number;
  occupations?: string[];
}): Promise<{
  works: EntityWorkItem[];
  isCompleteList: boolean;
  totalWorks: number;
}> {
  const { kind, id, occupations = [] } = params;

  if (kind === 'studios') {
    const rawItems: Array<{ media: RawEntityMediaNode }> = [];
    let hasNextPage = false;
    let total = 0;

    for (let page = 1; page <= MAX_ENTITY_PAGES; page++) {
      const data = await anilistQuery<{
        Studio?: {
          media?: {
            pageInfo?: { hasNextPage?: boolean; total?: number } | null;
            nodes?: RawEntityMediaNode[] | null;
          } | null;
        } | null;
      }>(
        'StudioFullMedia',
        STUDIO_MEDIA_QUERY,
        { id, page, perPage: ENTITY_PER_PAGE },
        ENTITY_REVALIDATE_SEC,
      );

      const conn = data.Studio?.media;
      for (const node of conn?.nodes ?? []) {
        rawItems.push({ media: node });
      }
      hasNextPage = Boolean(conn?.pageInfo?.hasNextPage);
      total = conn?.pageInfo?.total ?? rawItems.length;
      if (!hasNextPage) break;
    }

    const works = mergeEntityWorks(rawItems);
    return {
      works,
      isCompleteList: !hasNextPage,
      totalWorks: total || works.length,
    };
  }

  // Creators: choose source by occupation (character roles for voice actors, staff credits for others)
  const useVoiceRoles = isVoiceActorPrimary(occupations);
  const rawItems: Array<{ media: RawEntityMediaNode; characterNames?: string[] }> = [];
  let hasNextPage = false;
  let total = 0;

  if (useVoiceRoles) {
    for (let page = 1; page <= MAX_ENTITY_PAGES; page++) {
      const data = await anilistQuery<{
        Staff?: {
          characterMedia?: {
            pageInfo?: { hasNextPage?: boolean; total?: number } | null;
            edges?: Array<{
              characters?: Array<{ name?: { full?: string | null } | null } | null> | null;
              node?: RawEntityMediaNode | null;
            }> | null;
          } | null;
        } | null;
      }>(
        'StaffCharacterMedia',
        STAFF_CHARACTER_MEDIA_QUERY,
        { id, page, perPage: ENTITY_PER_PAGE },
        ENTITY_REVALIDATE_SEC,
      );

      const conn = data.Staff?.characterMedia;
      for (const edge of conn?.edges ?? []) {
        if (!edge.node) continue;
        const charNames = (edge.characters ?? [])
          .map((c) => c?.name?.full?.trim() || '')
          .filter(Boolean);
        rawItems.push({ media: edge.node, characterNames: charNames });
      }
      hasNextPage = Boolean(conn?.pageInfo?.hasNextPage);
      total = conn?.pageInfo?.total ?? rawItems.length;
      if (!hasNextPage) break;
    }
  }

  // Fallback to staffMedia if non-VA creator (or VA with zero characterMedia credits)
  if (!useVoiceRoles || rawItems.length === 0) {
    for (let page = 1; page <= MAX_ENTITY_PAGES; page++) {
      const data = await anilistQuery<{
        Staff?: {
          staffMedia?: {
            pageInfo?: { hasNextPage?: boolean; total?: number } | null;
            nodes?: RawEntityMediaNode[] | null;
          } | null;
        } | null;
      }>(
        'StaffProductionMedia',
        STAFF_MEDIA_QUERY,
        { id, page, perPage: ENTITY_PER_PAGE },
        ENTITY_REVALIDATE_SEC,
      );

      const conn = data.Staff?.staffMedia;
      for (const node of conn?.nodes ?? []) {
        rawItems.push({ media: node });
      }
      hasNextPage = Boolean(conn?.pageInfo?.hasNextPage);
      total = conn?.pageInfo?.total ?? rawItems.length;
      if (!hasNextPage) break;
    }
  }

  const works = mergeEntityWorks(rawItems);
  return {
    works,
    isCompleteList: !hasNextPage,
    totalWorks: total || works.length,
  };
}
