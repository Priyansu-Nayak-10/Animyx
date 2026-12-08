import { NextResponse, type NextRequest } from 'next/server';
import { AniListError } from '@/lib/anilist/client';
import { searchReleasedAnimeWithCorrection } from '@/lib/anilist/searchTypo';

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const q = sp.get('q')?.trim() || '';
    const page = Math.max(1, Number(sp.get('page') || '1') || 1);
    const limit = Math.min(50, Math.max(1, Number(sp.get('limit') || '20') || 20));
    const allowCorrection = sp.get('no_correct') !== '1';

    const result = await searchReleasedAnimeWithCorrection(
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
        limit,
      },
      allowCorrection,
    );

    return NextResponse.json(result, {
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=3600',
      },
    });
  } catch (err) {
    if (err instanceof AniListError && err.status === 429) {
      return NextResponse.json(
        { error: 'Search is busy right now. Please try again in a few seconds.' },
        { status: 429 },
      );
    }
    return NextResponse.json(
      { error: "Can't reach the anime search service right now. Please try again." },
      { status: 502 },
    );
  }
}
