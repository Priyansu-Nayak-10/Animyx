import { NextRequest, NextResponse } from 'next/server';
import { getWeeklyAiringSchedule } from '@/lib/anilist/client';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const start = Number(searchParams.get('start'));
  const end = Number(searchParams.get('end'));

  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return NextResponse.json({ error: 'Invalid start/end parameters' }, { status: 400 });
  }

  // Clamp window to max 14 days to prevent abuse
  if (end - start > 14 * 86400) {
    return NextResponse.json({ error: 'Range too large' }, { status: 400 });
  }

  try {
    const entries = await getWeeklyAiringSchedule(Math.floor(start), Math.floor(end));
    return NextResponse.json({ entries });
  } catch (err) {
    console.error('[api/schedule] failed:', err);
    return NextResponse.json({ error: 'Failed to fetch schedule' }, { status: 502 });
  }
}
