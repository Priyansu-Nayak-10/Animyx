import { NextResponse, type NextRequest } from 'next/server';
import { AniListError, getUpcomingAnimePage } from '@/lib/anilist/client';
import {
  checkRateLimit,
  getCachedApiResponse,
  setCachedApiResponse,
} from '@/lib/rateLimit';

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const page = Math.max(1, Number.parseInt(sp.get('page') || '1', 10) || 1);
  const cacheKey = `calendar-upcoming:v3:p${page}`;

  const cached = getCachedApiResponse(cacheKey);
  if (cached) {
    return NextResponse.json(cached, {
      headers: {
        'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=1800',
      },
    });
  }

  const limited = checkRateLimit(request, {
    scope: 'calendar-upcoming',
    limit: 20,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const res = await getUpcomingAnimePage(page, 18);
    setCachedApiResponse(cacheKey, res, 300_000);
    return NextResponse.json(res, {
      headers: {
        'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=1800',
      },
    });
  } catch (err) {
    if (err instanceof AniListError && err.status === 429) {
      return NextResponse.json(
        { error: 'AniList rate limit reached. Please wait a moment and try again.' },
        { status: 429, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    return NextResponse.json(
      { error: "Can't reach the anime service right now." },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
