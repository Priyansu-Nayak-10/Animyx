export type DubStatus = 'full' | 'partial' | 'none';

const MYDUBLIST_URL =
  'https://raw.githubusercontent.com/Joelis57/MyDubList/main/dubs/counts/dubbed_english.json';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const FETCH_TIMEOUT_MS = 10_000;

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

  return {
    full,
    partial,
    fetchedAt: Date.now(),
  };
}

async function fetchDataset(): Promise<DubDataset> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(MYDUBLIST_URL, {
      signal: controller.signal,
      next: { revalidate: 86400 },
    });
    if (!res.ok) {
      throw new Error(`MyDubList HTTP ${res.status}`);
    }
    const json: unknown = await res.json();
    const parsed = parseMyDubListJson(json);
    cachedDataset = parsed;
    return parsed;
  } catch (err) {
    // Keep the last good copy if a refresh fails.
    if (cachedDataset) {
      return cachedDataset;
    }
    console.warn('MyDubList fetch failed with no cached fallback:', err);
    return {
      full: new Set<number>(),
      partial: new Set<number>(),
      fetchedAt: 0,
    };
  } finally {
    clearTimeout(timer);
  }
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

/**
 * Strict variant for cron checks: returns `null` if MyDubList could not be fetched
 * or returned an empty dataset, so a failed/empty fetch never counts as a change.
 */
export async function getDubStatusMapForCron(
  malIds: number[],
): Promise<Record<number, DubStatus> | null> {
  const dataset = await getDataset();
  if (dataset.fetchedAt === 0 || (dataset.full.size === 0 && dataset.partial.size === 0)) {
    return null;
  }

  const result: Record<number, DubStatus> = {};
  const validIds = Array.from(
    new Set(malIds.filter((id) => Number.isInteger(id) && id > 0)),
  );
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
