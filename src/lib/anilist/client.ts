import { unstable_cache } from 'next/cache';
import { readPersistentCache, writePersistentCache } from './persistentCache';
import type {
  AiringScheduleEntry,
  AniListMediaStatus,
  AniListPageInfo,
  AniListSeason,
  Anime,
  AnimeDetail,
  AnimeStatus,
} from './types';
import type {
  ChainNodeBrief,
  ChainNodeWithRelations,
  ChainRelationEdge,
  SeriesExtraItem,
} from '@/lib/series/types';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const REQUEST_TIMEOUT_MS = 9000;
const MAX_CONCURRENT = 2;
const MIN_START_SPACING_MS = 700;
const RETRY_DELAYS_MS = [500, 1200] as const;

const ANILIST_REVALIDATE = {
  TRENDING_SEASON: 3600, // 1h
  SCHEDULE: 300, // 5m - keep near-future airing times fresh
  DETAIL: 86400, // 24h
  SEARCH: 300, // 5m
  GENRES: 604800, // 7 days
  WATCH_CHECK: 300, // 5m
} as const;

export const WATCH_CHECK_REVALIDATE_SECONDS = 0;

export class AniListError extends Error {
  readonly status?: number;
  readonly operationName: string;
  readonly isTimeout: boolean;
  readonly retryAfterMs?: number;
  readonly graphqlErrors?: Array<{ message: string; status?: number }>;

  constructor(
    message: string,
    opts: {
      operationName: string;
      status?: number;
      isTimeout?: boolean;
      retryAfterMs?: number;
      graphqlErrors?: Array<{ message: string; status?: number }>;
    },
  ) {
    super(message);
    this.name = 'AniListError';
    this.operationName = opts.operationName;
    this.status = opts.status;
    this.isTimeout = Boolean(opts.isTimeout);
    this.retryAfterMs = opts.retryAfterMs;
    this.graphqlErrors = opts.graphqlErrors;
  }
}

const MAX_STALE_CACHE = 200;
const staleCache = new Map<string, unknown>();

function setStaleCache(key: string, value: unknown) {
  if (staleCache.has(key)) staleCache.delete(key);
  while (staleCache.size >= MAX_STALE_CACHE) {
    const oldest = staleCache.keys().next().value;
    if (oldest === undefined) break;
    staleCache.delete(oldest);
  }
  staleCache.set(key, value);
}

let startGate: Promise<void> = Promise.resolve();
let lastStartAt = 0;
let activeCount = 0;
const concurrencyWaiters: Array<() => void> = [];

async function acquireSlot(): Promise<() => void> {
  while (activeCount >= MAX_CONCURRENT) {
    await new Promise<void>((resolve) => concurrencyWaiters.push(resolve));
  }
  activeCount += 1;

  let releaseGate!: () => void;
  const prevGate = startGate;
  startGate = new Promise<void>((resolve) => {
    releaseGate = resolve;
  });

  try {
    await prevGate;
    const waitMs = Math.max(0, MIN_START_SPACING_MS - (Date.now() - lastStartAt));
    if (waitMs > 0) {
      await new Promise((r) => setTimeout(r, waitMs));
    }
    lastStartAt = Date.now();
  } finally {
    releaseGate();
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeCount = Math.max(0, activeCount - 1);
    const next = concurrencyWaiters.shift();
    if (next) next();
  };
}

function parseRetryAfterMs(header: string | null): number | null {
  if (!header) return null;
  const trimmed = header.trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, 30000);
  }
  const targetMs = Date.parse(trimmed);
  if (!Number.isNaN(targetMs)) {
    return Math.min(Math.max(0, targetMs - Date.now()), 30000);
  }
  return null;
}

function isTimeoutError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.name === 'TimeoutError' || err.name === 'AbortError')
  );
}

interface RawGraphQLResponse<T> {
  data?: T;
  errors?: Array<{ message: string; status?: number }>;
}

async function executeAniListPost<T>(
  operationName: string,
  query: string,
  variables: Record<string, unknown>,
  retries = 2,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<{ data: T; retriesUsed: number }> {
  let retriesUsed = 0;
  let lastError: AniListError | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const release = await acquireSlot();
    let res: Response | null = null;
    let thrownErr: unknown = null;

    try {
      res = await fetch(ANILIST_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ query, variables }),
        cache: 'no-store',
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      thrownErr = err;
    } finally {
      release();
    }

    if (res?.ok) {
      const json = (await res.json()) as RawGraphQLResponse<T>;
      if (json.errors && json.errors.length > 0) {
        const firstStatus = json.errors[0]?.status;
        const msg = json.errors.map((e) => e.message).join('; ');
        lastError = new AniListError(`AniList GraphQL error (${operationName}): ${msg}`, {
          operationName,
          status: firstStatus,
          graphqlErrors: json.errors,
        });
        if (firstStatus === 429 || (firstStatus !== undefined && firstStatus >= 500)) {
          if (attempt < retries) {
            retriesUsed += 1;
            const delayMs = RETRY_DELAYS_MS[attempt] ?? 1000;
            await new Promise((r) => setTimeout(r, delayMs));
            continue;
          }
        }
        throw lastError;
      }
      if (json.data !== undefined) {
        return { data: json.data, retriesUsed };
      }
      throw new AniListError(`AniList returned empty data for ${operationName}`, {
        operationName,
      });
    }

    const timedOut = thrownErr ? isTimeoutError(thrownErr) : false;
    const status = res?.status;
    const isNetworkError = !res && !timedOut && thrownErr !== null;
    const causeCode =
      (thrownErr as { cause?: { code?: string }; code?: string } | null)?.cause?.code ??
      (thrownErr as { code?: string } | null)?.code;
    const retriable =
      timedOut ||
      isNetworkError ||
      status === 429 ||
      (status !== undefined && status >= 500);

    const retryAfterMs = res ? parseRetryAfterMs(res.headers.get('retry-after')) : null;
    lastError = new AniListError(
      timedOut
        ? `AniList request timed out after ${timeoutMs}ms (${operationName})`
        : status
          ? `AniList request failed (${status}) for ${operationName}`
          : `AniList network error${causeCode ? ` (${causeCode})` : ''} for ${operationName}`,
      { operationName, status, isTimeout: timedOut, retryAfterMs: retryAfterMs ?? undefined },
    );

    if (retriable && attempt < retries) {
      retriesUsed += 1;
      const baseDelay = RETRY_DELAYS_MS[attempt] ?? 1200;
      const jitter = Math.floor(Math.random() * 250);
      const delayMs = retryAfterMs ?? baseDelay + jitter;
      await new Promise((r) => setTimeout(r, delayMs));
      continue;
    }

    break;
  }

  throw lastError ?? new AniListError(`AniList request failed for ${operationName}`, { operationName });
}

const inflightQueries = new Map<string, Promise<unknown>>();

export async function anilistQuery<T>(
  operationName: string,
  query: string,
  variables: Record<string, unknown>,
  revalidateSeconds: number,
  opts?: { timeoutMs?: number; retries?: number; bypassCache?: boolean; tags?: string[] },
): Promise<T> {
  const startedAt = Date.now();
  const bypass = opts?.bypassCache || revalidateSeconds <= 0;
  const cacheKey = `${operationName}:${JSON.stringify(variables)}`;

  if (bypass) {
    const res = await executeAniListPost<T>(
      operationName,
      query,
      variables,
      opts?.retries ?? 2,
      opts?.timeoutMs ?? REQUEST_TIMEOUT_MS,
    );
    if (process.env.DEBUG_LOGS === 'true') {
      console.log(
        `[anilist] ${operationName} ${Date.now() - startedAt}ms retries=${res.retriesUsed} BYPASS`,
      );
    }
    return res.data;
  }

  const existingInflight = inflightQueries.get(cacheKey);
  if (existingInflight) {
    return existingInflight as Promise<T>;
  }

  let didExecuteFetch = false;
  let retriesUsed = 0;

  const cachedFn = unstable_cache(
    async () => {
      didExecuteFetch = true;
      const res = await executeAniListPost<T>(
        operationName,
        query,
        variables,
        opts?.retries ?? 2,
        opts?.timeoutMs ?? REQUEST_TIMEOUT_MS,
      );
      retriesUsed = res.retriesUsed;
      setStaleCache(cacheKey, res.data);
      return res.data;
    },
    ['anilist', operationName, query, JSON.stringify(variables)],
    { revalidate: revalidateSeconds, ...(opts?.tags?.length ? { tags: opts.tags } : {}) },
  );

  const runPromise = (async () => {
    try {
      const data = await cachedFn();
      setStaleCache(cacheKey, data);
      if (process.env.DEBUG_LOGS === 'true') {
        console.log(
          `[anilist] ${operationName} ${Date.now() - startedAt}ms retries=${retriesUsed} ${didExecuteFetch ? 'MISS' : 'HIT'}`,
        );
      }
      return data;
    } catch (err) {
      if (staleCache.has(cacheKey)) {
        console.warn(
          `[anilist] ${operationName} serving STALE after error:`,
          err instanceof Error ? err.message : String(err),
        );
        return staleCache.get(cacheKey) as T;
      }
      console.error(
        `[anilist] ${operationName} failed (${Date.now() - startedAt}ms, retries=${retriesUsed}):`,
        err instanceof Error ? err.message : String(err),
      );
      throw err;
    } finally {
      inflightQueries.delete(cacheKey);
    }
  })();

  inflightQueries.set(cacheKey, runPromise);
  return runPromise;
}

// --- Normalization helpers ---

function stripHtml(html: string | null | undefined): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&#x0*27;|&apos;/gi, "'")
    .replace(/&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&mdash;|&ndash;/gi, '—')
    .replace(/&hellip;/gi, '...')
    .replace(/\s+/g, ' ')
    .trim();
}

function mapAniListStatus(status: AniListMediaStatus | string | null | undefined): AnimeStatus {
  switch (status) {
    case 'NOT_YET_RELEASED':
      return 'Not yet aired';
    case 'RELEASING':
      return 'Airing';
    case 'FINISHED':
      return 'Finished';
    case 'CANCELLED':
      return 'Cancelled';
    case 'HIATUS':
      return 'Hiatus';
    default:
      return 'Finished';
  }
}

interface RawAniListMedia {
  id: number;
  idMal?: number | null;
  title?: {
    english?: string | null;
    romaji?: string | null;
    native?: string | null;
  } | null;
  coverImage?: {
    extraLarge?: string | null;
    large?: string | null;
  } | null;
  bannerImage?: string | null;
  description?: string | null;
  averageScore?: number | null;
  format?: string | null;
  episodes?: number | null;
  duration?: number | null;
  status?: AniListMediaStatus | null;
  season?: string | null;
  seasonYear?: number | null;
  startDate?: {
    year?: number | null;
    month?: number | null;
    day?: number | null;
  } | null;
  genres?: string[] | null;
  studios?: {
    nodes?: Array<{ name: string }> | null;
  } | null;
  nextAiringEpisode?: {
    episode: number;
    airingAt: number;
  } | null;
}

interface RawAniListMediaDetail extends RawAniListMedia {
  popularity?: number | null;
  trailer?: {
    id?: string | null;
    site?: string | null;
  } | null;
  externalLinks?: Array<{
    site: string;
    url: string;
    type?: string | null;
  }> | null;
  rankings?: Array<{
    rank: number;
    type: string;
    context: string;
    allTime: boolean;
  }> | null;
  characters?: {
    edges?: Array<{
      role?: string | null;
      node?: {
        id: number;
        name?: { full?: string | null } | null;
        image?: { large?: string | null } | null;
      } | null;
    }> | null;
  } | null;
  relations?: {
    edges?: Array<{
      relationType?: string | null;
      node?: {
        id: number;
        idMal?: number | null;
        type?: string | null;
        format?: string | null;
        status?: AniListMediaStatus | null;
        title?: { english?: string | null; romaji?: string | null } | null;
        coverImage?: { large?: string | null } | null;
      } | null;
    }> | null;
  } | null;
  recommendations?: {
    nodes?: Array<{
      mediaRecommendation?: {
        id: number;
        idMal?: number | null;
        format?: string | null;
        status?: AniListMediaStatus | null;
        averageScore?: number | null;
        title?: { english?: string | null; romaji?: string | null } | null;
        coverImage?: { extraLarge?: string | null; large?: string | null } | null;
      } | null;
    }> | null;
  } | null;
}

const MEDIA_CARD_FRAGMENT = `
  id
  idMal
  title {
    english
    romaji
    native
  }
  coverImage {
    extraLarge
    large
  }
  bannerImage
  description(asHtml: false)
  averageScore
  format
  episodes
  duration
  status
  season
  seasonYear
  startDate {
    year
    month
    day
  }
  genres
  studios(isMain: true) {
    nodes {
      name
    }
  }
  nextAiringEpisode {
    episode
    airingAt
  }
`;

function normalizeAnime(raw: RawAniListMedia): Anime {
  const english = raw.title?.english?.trim();
  const romaji = raw.title?.romaji?.trim();
  const native = raw.title?.native?.trim();

  return {
    id: raw.id,
    malId: raw.idMal ?? null,
    title: english || romaji || native || 'Unknown',
    titleRomaji: romaji || english || native || '',
    image: raw.coverImage?.extraLarge || raw.coverImage?.large || '',
    banner: raw.bannerImage || raw.coverImage?.extraLarge || null,
    synopsis: stripHtml(raw.description),
    score:
      typeof raw.averageScore === 'number' && raw.averageScore > 0
        ? Math.round((raw.averageScore / 10) * 10) / 10
        : null,
    format: raw.format ?? null,
    episodes: raw.episodes ?? null,
    duration: raw.duration ?? null,
    status: mapAniListStatus(raw.status),
    rawStatus: raw.status ?? null,
    season: raw.season ?? null,
    year: raw.seasonYear ?? null,
    startDate: raw.startDate
      ? {
          year: raw.startDate.year ?? null,
          month: raw.startDate.month ?? null,
          day: raw.startDate.day ?? null,
        }
      : null,
    genres: raw.genres ?? [],
    studios: (raw.studios?.nodes ?? []).map((s) => s.name).filter(Boolean),
    nextEpisode: raw.nextAiringEpisode
      ? {
          episode: raw.nextAiringEpisode.episode,
          airingAt: raw.nextAiringEpisode.airingAt,
        }
      : null,
  };
}

export function getCurrentAnimeSeason(date = new Date()): {
  season: AniListSeason;
  year: number;
} {
  const month = date.getUTCMonth() + 1;
  const year = date.getUTCFullYear();
  if (month <= 3) return { season: 'WINTER', year };
  if (month <= 6) return { season: 'SPRING', year };
  if (month <= 9) return { season: 'SUMMER', year };
  return { season: 'FALL', year };
}

// --- Operations ---

export async function getHeroTrendingAnime(limit = 5): Promise<Anime[]> {
  const query = `
    query HeroTrendingAnime($perPage: Int) {
      Page(page: 1, perPage: $perPage) {
        media(type: ANIME, status: RELEASING, sort: TRENDING_DESC, isAdult: false) {
          ${MEDIA_CARD_FRAGMENT}
        }
      }
    }
  `;
  const data = await anilistQuery<{ Page: { media: RawAniListMedia[] } }>(
    'HeroTrendingAnime',
    query,
    { perPage: limit },
    ANILIST_REVALIDATE.TRENDING_SEASON,
  );
  const items = (data.Page?.media ?? []).map(normalizeAnime);
  if (items.length >= limit) return items.slice(0, limit);

  const seen = new Set(items.map((a) => a.id));
  const fallback = await getSeasonNowAnime(limit + 5);
  for (const item of fallback) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      items.push(item);
    }
    if (items.length >= limit) break;
  }
  return items;
}

export async function getTrendingAnime(limit = 12): Promise<Anime[]> {
  const query = `
    query TrendingAnime($perPage: Int) {
      Page(page: 1, perPage: $perPage) {
        media(type: ANIME, isAdult: false, sort: TRENDING_DESC) {
          ${MEDIA_CARD_FRAGMENT}
        }
      }
    }
  `;
  const data = await anilistQuery<{ Page: { media: RawAniListMedia[] } }>(
    'TrendingAnime',
    query,
    { perPage: limit },
    ANILIST_REVALIDATE.TRENDING_SEASON,
  );
  return (data.Page?.media ?? []).map(normalizeAnime);
}

export function getNextAnimeSeason(date = new Date()): {
  season: AniListSeason;
  year: number;
} {
  const { season, year } = getCurrentAnimeSeason(date);
  switch (season) {
    case 'WINTER':
      return { season: 'SPRING', year };
    case 'SPRING':
      return { season: 'SUMMER', year };
    case 'SUMMER':
      return { season: 'FALL', year };
    case 'FALL':
      return { season: 'WINTER', year: year + 1 };
  }
}

export async function getSeasonAnime(
  season: AniListSeason,
  year: number,
  limit = 12,
): Promise<Anime[]> {
  const query = `
    query SeasonNowAnime($perPage: Int, $season: MediaSeason, $seasonYear: Int) {
      Page(page: 1, perPage: $perPage) {
        media(type: ANIME, isAdult: false, season: $season, seasonYear: $seasonYear, sort: POPULARITY_DESC) {
          ${MEDIA_CARD_FRAGMENT}
        }
      }
    }
  `;
  const data = await anilistQuery<{ Page: { media: RawAniListMedia[] } }>(
    'SeasonNowAnime',
    query,
    { perPage: limit, season, seasonYear: year },
    ANILIST_REVALIDATE.TRENDING_SEASON,
  );
  return (data.Page?.media ?? []).map(normalizeAnime);
}

async function getSeasonNowAnime(limit = 12): Promise<Anime[]> {
  const { season, year } = getCurrentAnimeSeason();
  return getSeasonAnime(season, year, limit);
}

export interface DiscoverParams {
  q?: string;
  genres?: string;
  tags?: string;
  year?: string;
  season?: string;
  type?: string;
  status?: string;
  min_score?: string;
  order_by?: string;
  sort?: string;
  page?: number;
  limit?: number;
}

function mapSortToAniList(orderBy?: string, sort?: string, hasQuery = false): string[] {
  const isAsc = sort === 'asc';
  switch (orderBy) {
    case 'relevance':
      return ['SEARCH_MATCH', 'POPULARITY_DESC'];
    case 'score':
      return [isAsc ? 'SCORE' : 'SCORE_DESC'];
    case 'popularity':
    case 'members':
      return [isAsc ? 'POPULARITY' : 'POPULARITY_DESC'];
    case 'trending':
      return ['TRENDING_DESC'];
    case 'start_date':
      return [isAsc ? 'START_DATE' : 'START_DATE_DESC'];
    case 'title':
      return [isAsc ? 'TITLE_ROMAJI' : 'TITLE_ROMAJI_DESC'];
    case 'favorites':
      return ['FAVOURITES_DESC'];
    default:
      return hasQuery ? ['SEARCH_MATCH', 'POPULARITY_DESC'] : ['POPULARITY_DESC'];
  }
}

function mapFormatFilter(type?: string): string[] | undefined {
  if (!type) return undefined;
  const upper = type.trim().toUpperCase();
  const allowed = new Set(['TV', 'TV_SHORT', 'MOVIE', 'SPECIAL', 'OVA', 'ONA', 'MUSIC']);
  return allowed.has(upper) ? [upper] : undefined;
}

function mapStatusFilter(status?: string): AniListMediaStatus | undefined {
  if (!status) return undefined;
  switch (status.trim().toLowerCase()) {
    case 'airing':
    case 'releasing':
      return 'RELEASING';
    case 'complete':
    case 'completed':
    case 'finished':
      return 'FINISHED';
    case 'upcoming':
    case 'not_yet_released':
      return 'NOT_YET_RELEASED';
    default:
      return undefined;
  }
}

export async function searchReleasedAnime(
  params: DiscoverParams,
): Promise<{ data: Anime[]; pagination: AniListPageInfo }> {
  const query = `
    query SearchReleasedAnime(
      $page: Int,
      $perPage: Int,
      $search: String,
      $genre_in: [String],
      $tag_in: [String],
      $seasonYear: Int,
      $season: MediaSeason,
      $format_in: [MediaFormat],
      $status: MediaStatus,
      $averageScore_greater: Int,
      $sort: [MediaSort]
    ) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          total
          currentPage
          lastPage
          hasNextPage
          perPage
        }
        media(
          type: ANIME,
          isAdult: false,
          status_not: NOT_YET_RELEASED,
          search: $search,
          genre_in: $genre_in,
          tag_in: $tag_in,
          seasonYear: $seasonYear,
          season: $season,
          format_in: $format_in,
          status: $status,
          averageScore_greater: $averageScore_greater,
          sort: $sort
        ) {
          ${MEDIA_CARD_FRAGMENT}
        }
      }
    }
  `;

  const genreList = params.genres
    ? params.genres
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean)
    : undefined;

  const tagList = params.tags
    ? params.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    : undefined;

  const parsedYear = params.year ? Number.parseInt(params.year, 10) : NaN;
  const parsedMinScore = params.min_score ? Number.parseFloat(params.min_score) : NaN;
  const seasonUpper = params.season?.trim().toUpperCase();
  const validSeason =
    seasonUpper === 'WINTER' ||
    seasonUpper === 'SPRING' ||
    seasonUpper === 'SUMMER' ||
    seasonUpper === 'FALL'
      ? seasonUpper
      : undefined;

  const hasQuery = Boolean(params.q?.trim());
  const sort =
    params.order_by && params.order_by !== 'shuffle'
      ? mapSortToAniList(params.order_by, params.sort, hasQuery)
      : hasQuery
        ? ['SEARCH_MATCH', 'POPULARITY_DESC']
        : ['POPULARITY_DESC'];

  const variables: Record<string, unknown> = {
    page: params.page ?? 1,
    perPage: params.limit ?? 20,
    sort,
  };

  if (params.q?.trim()) variables.search = params.q.trim();
  if (genreList && genreList.length > 0) variables.genre_in = genreList;
  if (tagList && tagList.length > 0) variables.tag_in = tagList;
  if (Number.isInteger(parsedYear) && parsedYear > 1900) variables.seasonYear = parsedYear;
  if (validSeason) variables.season = validSeason;
  const formatIn = mapFormatFilter(params.type);
  if (formatIn) variables.format_in = formatIn;
  const statusMapped = mapStatusFilter(params.status);
  if (statusMapped && statusMapped !== 'NOT_YET_RELEASED') variables.status = statusMapped;
  if (Number.isFinite(parsedMinScore) && parsedMinScore > 0) {
    variables.averageScore_greater = Math.round(parsedMinScore * 10) - 1;
  }

  const data = await anilistQuery<{
    Page: { pageInfo: Partial<AniListPageInfo>; media: RawAniListMedia[] };
  }>('SearchReleasedAnime', query, variables, ANILIST_REVALIDATE.SEARCH);

  const pageInfo = data.Page?.pageInfo;
  const perPage = pageInfo?.perPage ?? (params.limit ?? 20);
  const total = pageInfo?.total ?? 0;
  const lastPage =
    pageInfo?.lastPage ?? (total > 0 ? Math.max(1, Math.ceil(total / perPage)) : 1);
  return {
    data: (data.Page?.media ?? []).map(normalizeAnime),
    pagination: {
      total,
      currentPage: pageInfo?.currentPage ?? (params.page ?? 1),
      lastPage,
      hasNextPage: Boolean(pageInfo?.hasNextPage),
      perPage,
    },
  };
}

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(a: number) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function getShufflePoolAnime(
  params: Omit<DiscoverParams, 'page' | 'limit' | 'order_by' | 'sort'>,
  seed: string,
  page = 1,
  perPage = 18,
): Promise<{ data: Anime[]; pagination: AniListPageInfo }> {
  const rng = mulberry32(hashSeed(seed || 'animyx'));
  const p1 = 1 + Math.floor(rng() * 6);
  const p2 = ((p1 + 1 + Math.floor(rng() * 4)) % 6) + 1;

  const poolPages = await Promise.allSettled([
    searchReleasedAnime({
      ...params,
      min_score: params.min_score || '6.5',
      order_by: 'members',
      sort: 'desc',
      page: p1,
      limit: 50,
    }),
    searchReleasedAnime({
      ...params,
      min_score: params.min_score || '6.5',
      order_by: 'members',
      sort: 'desc',
      page: p2,
      limit: 50,
    }),
  ]);

  const seen = new Set<number>();
  const pool: Anime[] = [];
  let firstError: unknown = null;
  let anyFulfilled = false;
  for (const res of poolPages) {
    if (res.status !== 'fulfilled') {
      if (firstError === null) firstError = res.reason;
      continue;
    }
    anyFulfilled = true;
    for (const item of res.value.data) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        pool.push(item);
      }
    }
  }
  if (!anyFulfilled && firstError !== null) {
    throw firstError;
  }

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const total = pool.length;
  const lastPage = Math.max(1, Math.ceil(total / perPage));
  const safePage = Math.min(Math.max(1, page), lastPage);
  const start = (safePage - 1) * perPage;

  return {
    data: pool.slice(start, start + perPage),
    pagination: {
      total,
      currentPage: safePage,
      lastPage,
      hasNextPage: safePage < lastPage,
      perPage,
    },
  };
}

function upcomingSortKey(anime: Anime): number {
  const y = anime.startDate?.year ?? anime.year;
  if (!y) return Number.MAX_SAFE_INTEGER;
  const m = anime.startDate?.month ?? null;
  if (!m) return 1_000_000_000 + y;
  const d = anime.startDate?.day ?? 32;
  return y * 10000 + m * 100 + d;
}

export function isFutureOrUndatedUpcoming(anime: Anime, now = new Date()): boolean {
  if (anime.rawStatus && anime.rawStatus !== 'NOT_YET_RELEASED') {
    return false;
  }
  const y = anime.startDate?.year ?? anime.year;
  if (!y) return true;

  const curY = now.getUTCFullYear();
  const curM = now.getUTCMonth() + 1;
  const curD = now.getUTCDate();

  if (y < curY) return false;
  if (y > curY) return true;

  const m = anime.startDate?.month ?? null;
  if (!m) return true;
  if (m < curM) return false;
  if (m > curM) return true;

  const d = anime.startDate?.day ?? null;
  if (!d) return true;
  return d >= curD;
}

export function sortUpcomingAnime(list: Anime[]): Anime[] {
  return [...list].sort((a, b) => {
    const diff = upcomingSortKey(a) - upcomingSortKey(b);
    if (diff !== 0) return diff;
    return a.id - b.id;
  });
}

const MAX_TBA_UPCOMING = 100;

export function buildUpcomingPool(
  datedItems: Anime[],
  tbaItems: Anime[],
  maxTba = MAX_TBA_UPCOMING,
  now = new Date(),
): { pool: Anime[]; datedCount: number; tbaCount: number } {
  const seen = new Set<number>();
  const dated: Anime[] = [];
  const tba: Anime[] = [];

  for (const item of datedItems) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    if (!isFutureOrUndatedUpcoming(item, now)) continue;
    if (item.startDate?.year ?? item.year) {
      dated.push(item);
    } else {
      tba.push(item);
    }
  }

  for (const item of tbaItems) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    if (!isFutureOrUndatedUpcoming(item, now)) continue;
    if (item.startDate?.year ?? item.year) {
      dated.push(item);
    } else {
      tba.push(item);
    }
  }

  const cappedTba = tba.slice(0, Math.max(0, maxTba));
  const pool = sortUpcomingAnime([...dated, ...cappedTba]);
  return { pool, datedCount: dated.length, tbaCount: cappedTba.length };
}

export interface UpcomingPageResult {
  items: Anime[];
  hasNextPage: boolean;
  currentPage: number;
  totalPages: number;
  totalItems: number;
}

export function paginateUpcomingPool(
  pool: Anime[],
  page = 1,
  perPage = 18,
): UpcomingPageResult {
  const safePerPage = Math.max(1, Math.min(20, Math.trunc(perPage)));
  const totalItems = pool.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePerPage));
  const currentPage = Math.min(Math.max(1, Math.trunc(page)), totalPages);
  const start = (currentPage - 1) * safePerPage;

  return {
    items: pool.slice(start, start + safePerPage),
    hasNextPage: currentPage < totalPages,
    currentPage,
    totalPages,
    totalItems,
  };
}

const UPCOMING_DATED_MAX_PAGES = 10;
const UPCOMING_TBA_MAX_PAGES = 2;
const UPCOMING_POOL_PER_PAGE = 50;

const UPCOMING_MEDIA_FIELDS = `
  id
  idMal
  title {
    english
    romaji
    native
  }
  coverImage {
    extraLarge
    large
  }
  description(asHtml: false)
  averageScore
  format
  episodes
  status
  season
  seasonYear
  startDate {
    year
    month
    day
  }
  genres
  studios(isMain: true) {
    nodes {
      name
    }
  }
`;

async function fetchUpcomingDatedPage(
  page: number,
  minDateInt: number,
): Promise<{
  media: RawAniListMedia[];
  hasNextPage: boolean;
}> {
  const query = `
    query UpcomingDatedAnimePage($page: Int, $perPage: Int, $minDate: FuzzyDateInt) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          hasNextPage
        }
        media(type: ANIME, isAdult: false, status: NOT_YET_RELEASED, startDate_greater: $minDate, sort: [START_DATE, POPULARITY_DESC]) {
          ${UPCOMING_MEDIA_FIELDS}
        }
      }
    }
  `;

  const data = await anilistQuery<{
    Page: {
      pageInfo?: { hasNextPage?: boolean };
      media: RawAniListMedia[];
    };
  }>(
    'UpcomingDatedAnimePage_v3',
    query,
    { page, perPage: UPCOMING_POOL_PER_PAGE, minDate: minDateInt },
    10800,
  );

  return {
    media: data.Page?.media ?? [],
    hasNextPage: Boolean(data.Page?.pageInfo?.hasNextPage),
  };
}

async function fetchUpcomingTbaPage(page: number): Promise<{
  media: RawAniListMedia[];
  hasNextPage: boolean;
}> {
  const query = `
    query UpcomingTbaAnimePage($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          hasNextPage
        }
        media(type: ANIME, isAdult: false, status: NOT_YET_RELEASED, sort: [POPULARITY_DESC]) {
          ${UPCOMING_MEDIA_FIELDS}
        }
      }
    }
  `;

  const data = await anilistQuery<{
    Page: {
      pageInfo?: { hasNextPage?: boolean };
      media: RawAniListMedia[];
    };
  }>('UpcomingTbaAnimePage_v3', query, { page, perPage: UPCOMING_POOL_PER_PAGE }, 10800);

  return {
    media: data.Page?.media ?? [],
    hasNextPage: Boolean(data.Page?.pageInfo?.hasNextPage),
  };
}

export async function getUpcomingAnimePage(
  page = 1,
  perPage = 18,
): Promise<UpcomingPageResult> {
  const minDateInt = (new Date().getUTCFullYear() - 1) * 10000;
  const datedItems: Anime[] = [];
  for (let p = 1; p <= UPCOMING_DATED_MAX_PAGES; p += 1) {
    const res = await fetchUpcomingDatedPage(p, minDateInt);
    for (const raw of res.media) {
      if (raw?.id) datedItems.push(normalizeAnime(raw));
    }
    if (!res.hasNextPage || res.media.length === 0) break;
  }

  const tbaItems: Anime[] = [];
  for (let p = 1; p <= UPCOMING_TBA_MAX_PAGES; p += 1) {
    const res = await fetchUpcomingTbaPage(p);
    for (const raw of res.media) {
      if (raw?.id) tbaItems.push(normalizeAnime(raw));
    }
    if (!res.hasNextPage || res.media.length === 0) break;
  }

  const { pool } = buildUpcomingPool(datedItems, tbaItems, MAX_TBA_UPCOMING);
  return paginateUpcomingPool(pool, page, perPage);
}

const DISCOVER_THEMES = [
  'Isekai',
  'School',
  'Shounen',
  'Seinen',
  'Shoujo',
  'Josei',
  'Reincarnation',
  'Time Manipulation',
  'Historical',
  'Military',
  'Martial Arts',
  'Super Power',
  'Vampire',
  'Iyashikei',
] as const;

export async function getAnimeGenresAndThemes(): Promise<{
  genres: string[];
  themes: string[];
}> {
  const query = `
    query GenresAndThemes {
      GenreCollection
      MediaTagCollection {
        name
        isAdult
      }
    }
  `;
  const data = await anilistQuery<{
    GenreCollection: string[];
    MediaTagCollection: Array<{ name: string; isAdult: boolean }>;
  }>('GenresAndThemes', query, {}, ANILIST_REVALIDATE.GENRES);

  const genres = (data.GenreCollection ?? []).filter((g) => g && g !== 'Hentai');
  const validTags = new Set(
    (data.MediaTagCollection ?? []).filter((t) => t.name && !t.isAdult).map((t) => t.name),
  );
  const themes = DISCOVER_THEMES.filter((t) => validTags.has(t));

  return { genres, themes };
}

export async function getAnimeDetail(id: number): Promise<AnimeDetail> {
  const query = `
    query AnimeDetail($id: Int) {
      Media(id: $id, type: ANIME, isAdult: false) {
        ${MEDIA_CARD_FRAGMENT}
        popularity
        trailer {
          id
          site
        }
        externalLinks {
          site
          url
          type
        }
        rankings {
          rank
          type
          context
          allTime
        }
        characters(sort: [ROLE, RELEVANCE], page: 1, perPage: 8) {
          edges {
            role
            node {
              id
              name {
                full
              }
              image {
                large
              }
            }
          }
        }
        relations {
          edges {
            relationType
            node {
              id
              idMal
              type
              format
              status
              title {
                english
                romaji
              }
              coverImage {
                large
              }
            }
          }
        }
        recommendations(sort: RATING_DESC, page: 1, perPage: 10) {
          nodes {
            mediaRecommendation {
              id
              idMal
              format
              status
              averageScore
              title {
                english
                romaji
              }
              coverImage {
                extraLarge
                large
              }
            }
          }
        }
      }
    }
  `;

  const data = await anilistQuery<{ Media: RawAniListMediaDetail | null }>(
    'AnimeDetail',
    query,
    { id },
    ANILIST_REVALIDATE.DETAIL,
  );

  if (!data.Media) {
    throw new AniListError(`Anime ${id} not found`, {
      operationName: 'AnimeDetail',
      status: 404,
    });
  }

  const raw = data.Media;
  const base = normalizeAnime(raw);

  return {
    ...base,
    popularity: raw.popularity ?? null,
    trailer:
      raw.trailer?.id &&
      raw.trailer?.site &&
      /^[a-zA-Z0-9_-]{6,32}$/.test(raw.trailer.id)
        ? { id: raw.trailer.id, site: raw.trailer.site }
        : null,
    externalLinks: (raw.externalLinks ?? [])
      .filter((l) => /^https?:\/\//i.test(l.url))
      .map((l) => ({
        site: l.site,
        url: l.url,
        type: l.type ?? null,
      })),
    rankings: (raw.rankings ?? []).map((r) => ({
      rank: r.rank,
      type: r.type,
      context: r.context,
      allTime: r.allTime,
    })),
    characters: (raw.characters?.edges ?? [])
      .filter((e) => e.node)
      .slice(0, 8)
      .map((e) => ({
        id: e.node!.id,
        name: e.node!.name?.full || 'Unknown',
        role: e.role || 'SUPPORTING',
        image: e.node!.image?.large || '',
      })),
    relations: (raw.relations?.edges ?? [])
      .filter((e) => e.node && e.node.type === 'ANIME')
      .map((e) => ({
        id: e.node!.id,
        malId: e.node!.idMal ?? null,
        relationType: e.relationType || 'OTHER',
        title: e.node!.title?.english || e.node!.title?.romaji || 'Unknown',
        format: e.node!.format ?? null,
        type: e.node!.type ?? null,
        status: mapAniListStatus(e.node!.status),
        rawStatus: e.node!.status ?? null,
        image: e.node!.coverImage?.large || '',
      })),
    recommendations: (raw.recommendations?.nodes ?? [])
      .map((n) => n.mediaRecommendation)
      .filter((m): m is NonNullable<typeof m> => Boolean(m))
      .map((m) => ({
        id: m.id,
        malId: m.idMal ?? null,
        title: m.title?.english || m.title?.romaji || 'Unknown',
        image: m.coverImage?.extraLarge || m.coverImage?.large || '',
        score:
          typeof m.averageScore === 'number' && m.averageScore > 0
            ? Math.round((m.averageScore / 10) * 10) / 10
            : null,
        format: m.format ?? null,
        status: m.status ? mapAniListStatus(m.status) : undefined,
        rawStatus: m.status ?? null,
      })),
  };
}

export async function getWeeklyAiringSchedule(
  startUnix: number,
  endUnix: number,
): Promise<AiringScheduleEntry[]> {
  // Quantize to hour boundaries so page.tsx & calendar/page.tsx share the cache key
  const start = Math.floor(startUnix / 3600) * 3600;
  const end = Math.ceil(endUnix / 3600) * 3600;

  const query = `
    query WeeklyAiringSchedule($page: Int, $perPage: Int, $start: Int, $end: Int) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          hasNextPage
        }
        airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
          id
          episode
          airingAt
          media {
            id
            idMal
            isAdult
            title {
              english
              romaji
            }
            coverImage {
              large
            }
            averageScore
            format
            episodes
            status
          }
        }
      }
    }
  `;

  const results: AiringScheduleEntry[] = [];
  let page = 1;
  let hasNext = true;

  // Cap at 4 pages (200 entries) per week to keep requests bounded
  while (hasNext && page <= 4) {
    const data = await anilistQuery<{
      Page: {
        pageInfo: { hasNextPage: boolean };
        airingSchedules: Array<{
          id: number;
          episode: number;
          airingAt: number;
          media: RawAniListMedia & { isAdult?: boolean };
        }>;
      };
    }>(
      'WeeklyAiringSchedule',
      query,
      { page, perPage: 50, start, end },
      ANILIST_REVALIDATE.SCHEDULE,
      { timeoutMs: 20000, retries: 2 },
    );

    for (const entry of data.Page?.airingSchedules ?? []) {
      if (!entry.media || entry.media.isAdult) continue;
      results.push({
        id: entry.id,
        episode: entry.episode,
        airingAt: entry.airingAt,
        media: normalizeAnime(entry.media),
      });
    }

    hasNext = Boolean(data.Page?.pageInfo?.hasNextPage);
    page += 1;
  }

  return results;
}

export async function getWeeklyAiringScheduleWithFallback(
  startUnix: number,
  endUnix: number,
): Promise<{
  entries: AiringScheduleEntry[] | null;
  fromCache: boolean;
  updatedAt: string | null;
}> {
  const cacheKey = 'latest_week';
  try {
    const entries = await getWeeklyAiringSchedule(startUnix, endUnix);
    if (entries.length > 0) {
      void writePersistentCache('airing_schedule_cache', cacheKey, entries);
    }
    return { entries, fromCache: false, updatedAt: null };
  } catch {
    const saved = await readPersistentCache<AiringScheduleEntry[]>(
      'airing_schedule_cache',
      cacheKey,
    );
    if (saved && Array.isArray(saved.data) && saved.data.length > 0) {
      return {
        entries: saved.data,
        fromCache: true,
        updatedAt: saved.updatedAt,
      };
    }
    return { entries: null, fromCache: false, updatedAt: null };
  }
}

export async function getAnimeByIds(
  ids: number[],
  revalidateSeconds: number = ANILIST_REVALIDATE.DETAIL,
): Promise<Anime[]> {
  const unique = Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)));
  if (unique.length === 0) return [];

  const query = `
    query AnimeByIds($ids: [Int], $perPage: Int) {
      Page(page: 1, perPage: $perPage) {
        media(id_in: $ids, type: ANIME, isAdult: false) {
          ${MEDIA_CARD_FRAGMENT}
        }
      }
    }
  `;

  const operationName =
    revalidateSeconds === ANILIST_REVALIDATE.DETAIL ? 'AnimeByIds' : 'AnimeByIdsWatchCheck';

  const out: Anime[] = [];
  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    const data = await anilistQuery<{ Page: { media: RawAniListMedia[] } }>(
      operationName,
      query,
      { ids: chunk, perPage: chunk.length },
      revalidateSeconds,
    );
    out.push(...(data.Page?.media ?? []).map(normalizeAnime));
  }
  return out;
}

interface SequelRelationNode {
  id: number;
  malId: number | null;
  title: string;
  format: string | null;
  rawStatus: AniListMediaStatus | null;
  status: Anime['status'];
  image: string;
  banner: string | null;
  startDate: { year: number | null; month: number | null; day: number | null } | null;
}

export interface AnimeSequelRelations {
  id: number;
  sourceTitle?: string;
  sequels: SequelRelationNode[];
}

const ALLOWED_SEQUEL_FORMATS = new Set(['TV', 'ONA', 'MOVIE']);

export async function getAnimeSequelRelationsByIds(
  ids: number[],
  revalidateSeconds: number = ANILIST_REVALIDATE.WATCH_CHECK,
): Promise<AnimeSequelRelations[]> {
  const unique = Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)));
  if (unique.length === 0) return [];

  const query = `
    query AnimeSequelRelations($ids: [Int], $perPage: Int) {
      Page(page: 1, perPage: $perPage) {
        media(id_in: $ids, type: ANIME, isAdult: false) {
          id
          title {
            english
            romaji
          }
          relations {
            edges {
              relationType
              node {
                id
                idMal
                type
                format
                status
                title {
                  english
                  romaji
                }
                coverImage {
                  large
                }
                bannerImage
                startDate {
                  year
                  month
                  day
                }
              }
            }
          }
        }
      }
    }
  `;

  type RawRelEdge = {
    relationType?: string | null;
    node?: {
      id: number;
      idMal?: number | null;
      type?: string | null;
      format?: string | null;
      status?: AniListMediaStatus | null;
      title?: { english?: string | null; romaji?: string | null } | null;
      coverImage?: { large?: string | null } | null;
      bannerImage?: string | null;
      startDate?: { year?: number | null; month?: number | null; day?: number | null } | null;
    } | null;
  };

  const out: AnimeSequelRelations[] = [];
  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    const data = await anilistQuery<{
      Page: {
        media: Array<{
          id: number;
          title?: { english?: string | null; romaji?: string | null } | null;
          relations?: { edges?: RawRelEdge[] | null } | null;
        }>;
      };
    }>(
      'AnimeSequelRelations',
      query,
      { ids: chunk, perPage: chunk.length },
      revalidateSeconds,
    );

    for (const m of data.Page?.media ?? []) {
      // If AniList omitted relations/edges in a partial response, skip rather than saving []
      if (!m.relations || !Array.isArray(m.relations.edges)) {
        continue;
      }
      const sourceTitle = m.title?.english?.trim() || m.title?.romaji?.trim() || undefined;
      const seenSeqIds = new Set<number>();
      const sequels: SequelRelationNode[] = [];
      for (const edge of m.relations.edges) {
        const node = edge.node;
        if (!node || edge.relationType !== 'SEQUEL' || node.type !== 'ANIME') continue;
        if (!node.format || !ALLOWED_SEQUEL_FORMATS.has(node.format)) continue;
        if (seenSeqIds.has(node.id)) continue;
        seenSeqIds.add(node.id);
        sequels.push({
          id: node.id,
          malId: node.idMal ?? null,
          title: node.title?.english || node.title?.romaji || `Anime #${node.id}`,
          format: node.format,
          rawStatus: node.status ?? null,
          status: mapAniListStatus(node.status),
          image: node.coverImage?.large || '',
          banner: node.bannerImage ?? null,
          startDate: node.startDate
            ? {
                year: node.startDate.year ?? null,
                month: node.startDate.month ?? null,
                day: node.startDate.day ?? null,
              }
            : null,
        });
      }
      out.push({ id: m.id, ...(sourceTitle ? { sourceTitle } : {}), sequels });
    }
  }
  return out;
}

const CHAIN_NODE_FIELDS = `
  id
  type
  format
  status
  episodes
  seasonYear
  startDate {
    year
    month
    day
  }
  title {
    english
    romaji
  }
  coverImage {
    extraLarge
    large
  }
`;

/**
 * Fetches PREQUEL and SEQUEL relation edges for up to 50 anime IDs per AniList query.
 * Preserves relationsComplete=false whenever AniList omits relations.edges so partial
 * responses are never saved as final series chains.
 */
export async function getAnimeChainRelationsByIds(
  ids: number[],
  revalidateSeconds: number = ANILIST_REVALIDATE.DETAIL,
): Promise<ChainNodeWithRelations[]> {
  const unique = Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)));
  if (unique.length === 0) return [];

  const query = `
    query AnimeChainRelations($ids: [Int], $perPage: Int) {
      Page(page: 1, perPage: $perPage) {
        media(id_in: $ids, type: ANIME, isAdult: false) {
          ${CHAIN_NODE_FIELDS}
          relations {
            edges {
              relationType
              node {
                ${CHAIN_NODE_FIELDS}
              }
            }
          }
        }
      }
    }
  `;

  type RawChainNode = {
    id: number;
    type?: string | null;
    format?: string | null;
    status?: AniListMediaStatus | null;
    episodes?: number | null;
    seasonYear?: number | null;
    startDate?: { year?: number | null; month?: number | null; day?: number | null } | null;
    title?: { english?: string | null; romaji?: string | null } | null;
    coverImage?: { extraLarge?: string | null; large?: string | null } | null;
  };

  type RawChainMedia = RawChainNode & {
    relations?: {
      edges?: Array<{
        relationType?: string | null;
        node?: RawChainNode | null;
      }> | null;
    } | null;
  };

  const toBrief = (raw: RawChainNode): ChainNodeBrief => ({
    id: raw.id,
    titleEnglish: raw.title?.english?.trim() || null,
    titleRomaji: raw.title?.romaji?.trim() || null,
    format: raw.format ?? null,
    rawStatus: raw.status ?? null,
    episodes: typeof raw.episodes === 'number' ? raw.episodes : null,
    year: raw.startDate?.year ?? raw.seasonYear ?? null,
    startDate: raw.startDate
      ? {
          year: raw.startDate.year ?? null,
          month: raw.startDate.month ?? null,
          day: raw.startDate.day ?? null,
        }
      : null,
    imageUrl: raw.coverImage?.extraLarge || raw.coverImage?.large || null,
  });

  const out: ChainNodeWithRelations[] = [];
  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    const data = await anilistQuery<{ Page: { media: RawChainMedia[] } }>(
      'AnimeChainRelations',
      query,
      { ids: chunk, perPage: chunk.length },
      revalidateSeconds,
    );

    for (const m of data.Page?.media ?? []) {
      const relationsComplete = Boolean(m.relations && Array.isArray(m.relations.edges));
      const edges: ChainRelationEdge[] = [];
      const seenEdgeKeys = new Set<string>();

      if (relationsComplete) {
        for (const edge of m.relations?.edges ?? []) {
          const rel = edge.relationType;
          const node = edge.node;
          if (!node || node.type !== 'ANIME') continue;
          if (rel !== 'PREQUEL' && rel !== 'SEQUEL') continue;
          const key = `${rel}:${node.id}`;
          if (seenEdgeKeys.has(key)) continue;
          seenEdgeKeys.add(key);
          edges.push({ relationType: rel, node: toBrief(node) });
        }
      }

      out.push({
        ...toBrief(m),
        relationsComplete,
        edges,
      });
    }
  }
  return out;
}

const EXTRA_FORMATS = new Set(['MOVIE', 'OVA', 'SPECIAL', 'TV_SHORT']);
const EXTRA_RELATIONS = new Set([
  'PREQUEL',
  'SEQUEL',
  'SIDE_STORY',
  'SUMMARY',
  'SPIN_OFF',
  'PARENT',
]);

/**
 * Fetches related Movies, OVAs, Specials, TV Shorts, and Spin-offs for a series'
 * main-season IDs using the existing AniList limiter and 24h cache.
 * Excludes any IDs in `excludeIds` (e.g. main TV/ONA seasons already in the stack).
 */
export async function getAnimeExtrasByIds(
  memberIds: number[],
  excludeIds: number[] = [],
): Promise<SeriesExtraItem[]> {
  const unique = Array.from(
    new Set(memberIds.filter((id) => Number.isInteger(id) && id > 0)),
  ).slice(0, 30);
  if (unique.length === 0) return [];

  const excluded = new Set(excludeIds);
  const query = `
    query AnimeSeriesExtras($ids: [Int], $perPage: Int) {
      Page(page: 1, perPage: $perPage) {
        media(id_in: $ids, type: ANIME, isAdult: false) {
          id
          relations {
            edges {
              relationType
              node {
                ${CHAIN_NODE_FIELDS}
                type
              }
            }
          }
        }
      }
    }
  `;

  type RawExtraNode = {
    id: number;
    type?: string | null;
    format?: string | null;
    status?: AniListMediaStatus | null;
    episodes?: number | null;
    seasonYear?: number | null;
    startDate?: { year?: number | null; month?: number | null; day?: number | null } | null;
    title?: { english?: string | null; romaji?: string | null } | null;
    coverImage?: { extraLarge?: string | null; large?: string | null } | null;
  };

  const map = new Map<number, SeriesExtraItem & { sortKey: number }>();

  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    const data = await anilistQuery<{
      Page: {
        media: Array<{
          id: number;
          relations?: {
            edges?: Array<{
              relationType?: string | null;
              node?: RawExtraNode | null;
            }> | null;
          } | null;
        }>;
      };
    }>(
      'AnimeSeriesExtras',
      query,
      { ids: chunk, perPage: chunk.length },
      ANILIST_REVALIDATE.DETAIL,
    );

    for (const m of data.Page?.media ?? []) {
      for (const edge of m.relations?.edges ?? []) {
        const rel = edge.relationType ?? '';
        const node = edge.node;
        if (!node || node.type !== 'ANIME') continue;
        if (excluded.has(node.id)) continue;
        if (!EXTRA_RELATIONS.has(rel)) continue;

        const isExtraFormat = Boolean(node.format && EXTRA_FORMATS.has(node.format));
        const isSpinOffOrSide = rel === 'SPIN_OFF' || rel === 'SIDE_STORY' || rel === 'SUMMARY' || rel === 'PARENT';
        if (!isExtraFormat && !isSpinOffOrSide) continue;

        if (map.has(node.id)) continue;

        const year = node.startDate?.year ?? node.seasonYear ?? null;
        const month = node.startDate?.month ?? 13;
        const day = node.startDate?.day ?? 32;
        const sortKey = year ? year * 10_000 + month * 100 + day : Number.MAX_SAFE_INTEGER;

        const relationLabel =
          rel === 'SPIN_OFF'
            ? 'Spin-off'
            : rel === 'SIDE_STORY'
              ? 'Side Story'
              : rel === 'SUMMARY'
                ? 'Summary'
                : rel === 'PARENT'
                  ? 'Parent Story'
                  : node.format || 'Extra';

        map.set(node.id, {
          id: node.id,
          title: node.title?.english?.trim() || node.title?.romaji?.trim() || `Anime #${node.id}`,
          format: node.format ?? null,
          relationLabel,
          rawStatus: node.status ?? null,
          episodes: typeof node.episodes === 'number' ? node.episodes : null,
          year,
          imageUrl: node.coverImage?.extraLarge || node.coverImage?.large || null,
          sortKey,
        });
      }
    }
  }

  return Array.from(map.values())
    .sort((a, b) => (a.sortKey !== b.sortKey ? a.sortKey - b.sortKey : a.id - b.id))
    .map((item) => ({
      id: item.id,
      title: item.title,
      format: item.format,
      relationLabel: item.relationLabel,
      rawStatus: item.rawStatus,
      episodes: item.episodes,
      year: item.year,
      imageUrl: item.imageUrl,
    }));
}

export async function getAnimeByMalIds(malIds: number[]): Promise<Anime[]> {
  const unique = Array.from(new Set(malIds.filter((id) => Number.isInteger(id) && id > 0)));
  if (unique.length === 0) return [];

  const query = `
    query AnimeByMalIds($idMalIn: [Int], $perPage: Int) {
      Page(page: 1, perPage: $perPage) {
        media(idMal_in: $idMalIn, type: ANIME) {
          ${MEDIA_CARD_FRAGMENT}
        }
      }
    }
  `;

  const out: Anime[] = [];
  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    const data = await anilistQuery<{ Page: { media: RawAniListMedia[] } }>(
      'AnimeByMalIds',
      query,
      { idMalIn: chunk, perPage: chunk.length },
      ANILIST_REVALIDATE.DETAIL,
    );
    out.push(...(data.Page?.media ?? []).map(normalizeAnime));
  }
  return out;
}

export async function getBatchAnimeRecommendations(ids: number[]): Promise<Anime[]> {
  const cleanIds = ids.slice(0, 10).filter((id) => Number.isInteger(id) && id > 0);
  if (cleanIds.length === 0) return [];

  const query = `
    query BatchAnimeRecommendations($ids: [Int]) {
      Page(page: 1, perPage: 10) {
        media(id_in: $ids, type: ANIME) {
          id
          recommendations(sort: RATING_DESC, perPage: 6) {
            nodes {
              mediaRecommendation {
                id
                idMal
                format
                averageScore
                episodes
                genres
                status
                title {
                  english
                  romaji
                }
                coverImage {
                  extraLarge
                  large
                }
              }
            }
          }
        }
      }
    }
  `;

  const data = await anilistQuery<{
    Page: {
      media: Array<{
        id: number;
        recommendations?: {
          nodes?: Array<{
            mediaRecommendation?: {
              id: number;
              idMal?: number | null;
              format?: string | null;
              averageScore?: number | null;
              episodes?: number | null;
              genres?: string[] | null;
              status?: AniListMediaStatus | null;
              title?: { english?: string | null; romaji?: string | null } | null;
              coverImage?: { extraLarge?: string | null; large?: string | null } | null;
            } | null;
          }> | null;
        } | null;
      }>;
    };
  }>('BatchAnimeRecommendations', query, { ids: cleanIds }, ANILIST_REVALIDATE.TRENDING_SEASON);

  const recMap = new Map<number, Anime>();
  for (const media of data.Page?.media ?? []) {
    for (const node of media.recommendations?.nodes ?? []) {
      const m = node.mediaRecommendation;
      if (!m || recMap.has(m.id)) continue;
      recMap.set(m.id, {
        id: m.id,
        malId: m.idMal ?? null,
        title: m.title?.english || m.title?.romaji || 'Unknown',
        titleRomaji: m.title?.romaji || m.title?.english || '',
        image: m.coverImage?.extraLarge || m.coverImage?.large || '',
        banner: null,
        synopsis: '',
        score:
          typeof m.averageScore === 'number' && m.averageScore > 0
            ? Math.round((m.averageScore / 10) * 10) / 10
            : null,
        format: m.format ?? null,
        episodes: m.episodes ?? null,
        duration: null,
        status: mapAniListStatus(m.status),
        rawStatus: m.status ?? null,
        season: null,
        year: null,
        genres: m.genres ?? [],
        studios: [],
        nextEpisode: null,
      });
    }
  }
  return Array.from(recMap.values());
}

export async function checkAniListHealth(): Promise<{
  ok: boolean;
  latencyMs: number;
  error?: string;
}> {
  const startedAt = Date.now();
  try {
    await executeAniListPost<{ GenreCollection: string[] }>(
      'HealthCheck',
      `query HealthCheck { GenreCollection }`,
      {},
      0,
    );
    return { ok: true, latencyMs: Date.now() - startedAt };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : 'Unknown error',
    };
  }
}
