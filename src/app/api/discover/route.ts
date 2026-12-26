import { NextResponse, type NextRequest } from 'next/server';
import { AniListError } from '@/lib/anilist/client';
import { buildDiscoverCacheKey, discoverAnime } from '@/lib/anilist/discover';
import {
  checkRateLimit,
  getCachedApiResponse,
  setCachedApiResponse,
} from '@/lib/rateLimit';

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const cacheKey = buildDiscoverCacheKey(sp);
  const cached = getCachedApiResponse(cacheKey);
  if (cached) {
    return NextResponse.json(cached, {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=300',
      },
    });
  }

  const limited = checkRateLimit(request, { scope: 'discover', limit: 15, windowMs: 60_000 });
  if (limited) return limited;

  try {
    const page = Math.max(1, Number.parseInt(sp.get('page') || '1', 10) || 1);

    const result = await discoverAnime({
      q: sp.get('q')?.trim() || undefined,
      genres: sp.get('genres') || undefined,
      tags: sp.get('tags') || undefined,
      year: sp.get('year') || undefined,
      season: sp.get('season') || undefined,
      type: sp.get('type') || undefined,
      status: sp.get('status') || undefined,
      min_score: sp.get('min_score') || undefined,
      order_by: sp.get('order_by') || undefined,
      page,
      seed: sp.get('seed') || undefined,
    });

    setCachedApiResponse(cacheKey, result, 300_000);

    return NextResponse.json(result, {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=300',
      },
    });
  } catch (err) {
    if (err instanceof AniListError && err.status === 429) {
      return NextResponse.json(
        {
          error: 'AniList rate limit reached (30 req/min). Please wait a moment and try again.',
          code: 'RATE_LIMITED',
        },
        {
          status: 429,
          headers: { 'Cache-Control': 'no-store' },
        },
      );
    }

    return NextResponse.json(
      {
        error: "Can't reach the anime service right now. Please try again.",
        code: 'UPSTREAM_ERROR',
      },
      {
        status: 502,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }
}
