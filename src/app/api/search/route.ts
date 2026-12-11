import { NextResponse, type NextRequest } from 'next/server';
import { AniListError } from '@/lib/anilist/client';
import { getCachedPopularAnimeIndex } from '@/lib/anilist/searchIndex';
import { rankSearchResults } from '@/lib/anilist/searchRank';
import { searchReleasedAnimeWithCorrection } from '@/lib/anilist/searchTypo';
import {
  checkRateLimit,
  getCachedApiResponse,
  setCachedApiResponse,
} from '@/lib/rateLimit';

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const cacheKey = `search:${sp.toString()}`;
  const cached = getCachedApiResponse(cacheKey);
  if (cached) {
    return NextResponse.json(cached, {
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=3600',
      },
    });
  }

  const isSuggest = sp.get('mode') === 'suggest';
  const limited = checkRateLimit(request, {
    scope: isSuggest ? 'search-suggest' : 'search',
    limit: isSuggest ? 30 : 15,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const q = sp.get('q')?.trim() || '';
    const page = Math.max(1, Number(sp.get('page') || '1') || 1);
    const requestedLimit = Math.min(
      50,
      Math.max(1, Number(sp.get('limit') || (isSuggest ? '8' : '20')) || 20),
    );
    const fetchLimit = isSuggest ? Math.max(24, requestedLimit) : requestedLimit;
    const allowCorrection = !isSuggest && sp.get('no_correct') !== '1';

    let liveErr: unknown = null;
    const [result, popularIndex] = await Promise.all([
      searchReleasedAnimeWithCorrection(
        {
          q: q || undefined,
          genres: sp.get('genres') || undefined,
          year: sp.get('year') || undefined,
          season: sp.get('season') || undefined,
          type: sp.get('type') || undefined,
          status: sp.get('status') || undefined,
          min_score: sp.get('min_score') || undefined,
          order_by: sp.get('order_by') || undefined,
          sort: sp.get('sort') || 'desc',
          page,
          limit: fetchLimit,
        },
        allowCorrection,
      ).catch((err) => {
        liveErr = err;
        return null;
      }),
      isSuggest && q ? getCachedPopularAnimeIndex().catch(() => []) : Promise.resolve([]),
    ]);

    if (!result && (!isSuggest || popularIndex.length === 0)) {
      throw liveErr ?? new Error('Search failed');
    }

    const baseResult = result ?? {
      data: [],
      pagination: {
        total: 0,
        currentPage: 1,
        lastPage: 1,
        hasNextPage: false,
        perPage: requestedLimit,
      },
    };

    const payload =
      isSuggest && q
        ? {
            ...baseResult,
            data: rankSearchResults(
              baseResult.data,
              baseResult.corrected && baseResult.correctedQuery ? baseResult.correctedQuery : q,
              requestedLimit,
              popularIndex,
            ),
          }
        : baseResult;

    setCachedApiResponse(cacheKey, payload, 300_000);

    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=3600',
      },
    });
  } catch (err) {
    if (err instanceof AniListError && err.status === 429) {
      return NextResponse.json(
        { error: 'Search is busy right now. Please try again in a few seconds.' },
        { status: 429, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    return NextResponse.json(
      { error: "Can't reach the anime search service right now. Please try again." },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
