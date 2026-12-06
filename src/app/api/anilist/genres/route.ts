import { NextResponse } from 'next/server';
import { getAnimeGenres } from '@/lib/anilist/client';

export async function GET() {
  try {
    const data = await getAnimeGenres();
    return NextResponse.json({ data });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch genres';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
