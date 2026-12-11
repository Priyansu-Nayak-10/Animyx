import { NextResponse, type NextRequest } from 'next/server';

interface Bucket {
  timestamps: number[];
}

interface CacheEntry {
  expiresAt: number;
  payload: unknown;
}

const MAX_BUCKETS = 2000;
const MAX_CACHE_ENTRIES = 300;
const buckets = new Map<string, Bucket>();
const responseCache = new Map<string, CacheEntry>();

export function getClientIp(req: NextRequest): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
}

export function getCachedApiResponse<T>(cacheKey: string): T | null {
  const entry = responseCache.get(cacheKey);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    responseCache.delete(cacheKey);
    return null;
  }
  return entry.payload as T;
}

export function setCachedApiResponse(
  cacheKey: string,
  payload: unknown,
  ttlMs = 300_000,
): void {
  if (responseCache.has(cacheKey)) responseCache.delete(cacheKey);
  while (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = responseCache.keys().next().value;
    if (oldest === undefined) break;
    responseCache.delete(oldest);
  }
  responseCache.set(cacheKey, {
    expiresAt: Date.now() + ttlMs,
    payload,
  });
}

/**
 * Lightweight per-instance sliding-window rate limiter for uncached upstream requests.
 * Returns a 429 NextResponse if the IP exceeds `limit` within `windowMs`, or null if allowed.
 */
export function checkRateLimit(
  req: NextRequest,
  opts: { scope: string; limit?: number; windowMs?: number },
): NextResponse | null {
  const limit = opts.limit ?? 15;
  const windowMs = opts.windowMs ?? 60_000;
  const now = Date.now();
  const cutoff = now - windowMs;
  const key = `${opts.scope}:${getClientIp(req)}`;

  let bucket = buckets.get(key);
  if (!bucket) {
    if (buckets.size >= MAX_BUCKETS) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey !== undefined) buckets.delete(oldestKey);
    }
    bucket = { timestamps: [] };
    buckets.set(key, bucket);
  }

  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return NextResponse.json(
      {
        error: 'Too many requests. Please wait a moment and try again.',
        code: 'RATE_LIMITED',
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(retryAfterSec),
          'Cache-Control': 'no-store',
        },
      },
    );
  }

  bucket.timestamps.push(now);
  return null;
}
