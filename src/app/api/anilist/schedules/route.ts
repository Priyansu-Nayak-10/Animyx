import { NextResponse, type NextRequest } from 'next/server';
import { getWeeklyAiringSchedule } from '@/lib/anilist/client';

export async function GET(req: NextRequest) {
  const nowSec = Math.floor(Date.now() / 1000);
  const startParam = Number(req.nextUrl.searchParams.get('start'));
  const endParam = Number(req.nextUrl.searchParams.get('end'));

  const startUnix = Number.isFinite(startParam) && startParam > 0 ? startParam : nowSec - 86400;
  const endUnix = Number.isFinite(endParam) && endParam > startUnix ? endParam : startUnix + 7 * 86400;

  try {
    const data = await getWeeklyAiringSchedule(startUnix, endUnix);
    return NextResponse.json({ startUnix, endUnix, data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load airing schedule' },
      { status: 502 },
    );
  }
}
