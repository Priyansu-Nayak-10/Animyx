import { NextResponse, type NextRequest } from 'next/server';
import { searchAnime } from '@/lib/anilist/client';

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const result = await searchAnime({
      q: sp.get('q') || undefined,
      genres: sp.get('genres') || undefined,
      year: sp.get('year') || undefined,
      season: sp.get('season') || undefined,
      type: sp.get('type') || undefined,
      status: sp.get('status') || undefined,
      min_score: sp.get('min_score') || undefined,
      order_by: sp.get('order_by') || 'members',
      sort: sp.get('sort') || 'desc',
      page: Number(sp.get('page') || '1'),
      limit: Number(sp.get('limit') || '24'),
    });

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch search results';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
