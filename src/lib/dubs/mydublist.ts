export type DubStatus = 'full' | 'partial' | 'none';

const MYDUBLIST_URL =
  'https://raw.githubusercontent.com/Joelis57/MyDubList/main/dubs/counts/dubbed_english.json';
const CACHE_TTL_MS = 11 * 60 * 60 * 1000; // 11 hours (<= 12h for twice-daily cron)
const FETCH_TIMEOUT_MS = 15_000;
const FETCH_MAX_ATTEMPTS = 2;
const FETCH_RETRY_DELAY_MS = 300;

interface DubDataset {
  full: Set<number>;
  partial: Set<number>;
  fetchedAt: number;
}

let cachedDataset: DubDataset | null = null;
let inflightFetch: Promise<DubDataset> | null = null;

function parseMyDubListJson(raw: unknown): DubDataset {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid MyDubList JSON payload');
  }

  const record = raw as Record<string, unknown>;
  const partial = new Set<number>();
  if (Array.isArray(record.partial)) {
    for (const item of record.partial) {
      const id = typeof item === 'number' ? item : Number(item);
      if (Number.isInteger(id) && id > 0) {
        partial.add(id);
      }
    }
  }

  const full = new Set<number>();
  for (const [key, value] of Object.entries(record)) {
    if (key === 'partial') continue;
    const id = Number.parseInt(key, 10);
    if (!Number.isInteger(id) || id <= 0) continue;
    if (partial.has(id)) continue;
    if (typeof value === 'number' && value > 0) {
      full.add(id);
    }
  }

  if (full.size === 0 && partial.size === 0) {
    throw new Error('Empty MyDubList dataset');
  }

  return {
    full,
    partial,
    fetchedAt: Date.now(),
  };
}

function isDatasetValid(dataset: DubDataset): boolean {
  return dataset.fetchedAt > 0 && (dataset.full.size > 0 || dataset.partial.size > 0);
}

async function fetchDatasetOnce(): Promise<DubDataset> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(MYDUBLIST_URL, {
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`MyDubList HTTP ${res.status}`);
    }
    const json: unknown = await res.json();
    return parseMyDubListJson(json);
  } finally {
    clearTimeout(timer);
  }
}

async function fetchDataset(): Promise<DubDataset> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= FETCH_MAX_ATTEMPTS; attempt += 1) {
    try {
      const parsed = await fetchDatasetOnce();
      cachedDataset = parsed;
      return parsed;
    } catch (err) {
      lastError = err;
      if (attempt < FETCH_MAX_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, FETCH_RETRY_DELAY_MS));
      }
    }
  }

  // Keep the last good copy if a refresh fails.
  if (cachedDataset && isDatasetValid(cachedDataset)) {
    return cachedDataset;
  }
  console.warn('MyDubList fetch failed with no cached fallback:', lastError);
  return {
    full: new Set<number>(),
    partial: new Set<number>(),
    fetchedAt: 0,
  };
}

async function getDataset(): Promise<DubDataset> {
  if (cachedDataset && Date.now() - cachedDataset.fetchedAt < CACHE_TTL_MS) {
    return cachedDataset;
  }

  if (!inflightFetch) {
    inflightFetch = fetchDataset().finally(() => {
      inflightFetch = null;
    });
  }

  return inflightFetch;
}

export async function getDubStatus(
  malId: number | null | undefined,
): Promise<DubStatus> {
  if (!malId || !Number.isInteger(malId) || malId <= 0) {
    return 'none';
  }
  const dataset = await getDataset();
  if (dataset.partial.has(malId)) return 'partial';
  if (dataset.full.has(malId)) return 'full';
  return 'none';
}

export async function getDubStatusMap(
  malIds: number[],
): Promise<Record<number, DubStatus>> {
  const result: Record<number, DubStatus> = {};
  const validIds = Array.from(
    new Set(malIds.filter((id) => Number.isInteger(id) && id > 0)),
  );
  if (validIds.length === 0) return result;

  const dataset = await getDataset();
  for (const id of validIds) {
    if (dataset.partial.has(id)) {
      result[id] = 'partial';
    } else if (dataset.full.has(id)) {
      result[id] = 'full';
    } else {
      result[id] = 'none';
    }
  }
  return result;
}

export interface DubStatusMapResult {
  ok: boolean;
  statuses: Record<number, DubStatus>;
}

/**
 * Shared strict lookup used by `/api/dubs` and cron jobs.
 * Returns `ok: false` when MyDubList could not be fetched or returned empty
 * data, so callers never cache a failed/empty fetch as `'none'`.
 */
export async function getDubStatusMapStrict(
  malIds: number[],
): Promise<DubStatusMapResult> {
  const result: Record<number, DubStatus> = {};
  const validIds = Array.from(
    new Set(malIds.filter((id) => Number.isInteger(id) && id > 0)),
  );
  if (validIds.length === 0) {
    return { ok: true, statuses: result };
  }

  const dataset = await getDataset();
  if (!isDatasetValid(dataset)) {
    return { ok: false, statuses: {} };
  }

  for (const id of validIds) {
    if (dataset.partial.has(id)) {
      result[id] = 'partial';
    } else if (dataset.full.has(id)) {
      result[id] = 'full';
    } else {
      result[id] = 'none';
    }
  }
  return { ok: true, statuses: result };
}

/**
 * Strict variant for cron checks: returns `null` if MyDubList could not be fetched
 * or returned an empty dataset, so a failed/empty fetch never counts as a change.
 */
export async function getDubStatusMapForCron(
  malIds: number[],
): Promise<Record<number, DubStatus> | null> {
  const res = await getDubStatusMapStrict(malIds);
  return res.ok ? res.statuses : null;
}

export function __resetDubCacheForTests(): void {
  cachedDataset = null;
  inflightFetch = null;
}
