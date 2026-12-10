import { NextRequest, NextResponse } from 'next/server';
import { getWeeklyAiringSchedule } from '@/lib/anilist/client';

const ONE_DAY_SEC = 86400;
const EIGHT_DAYS_SEC = 8 * ONE_DAY_SEC;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawStart = Number(searchParams.get('start'));
  const rawEnd = Number(searchParams.get('end'));

  if (!Number.isInteger(rawStart) || !Number.isInteger(rawEnd) || rawEnd <= rawStart) {
    return NextResponse.json({ error: 'Invalid start/end parameters' }, { status: 400 });
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const minBound = nowSec - ONE_DAY_SEC;
  const maxBound = nowSec + EIGHT_DAYS_SEC;

  const clampedStart = Math.max(minBound, Math.min(maxBound, rawStart));
  const clampedEnd = Math.max(minBound, Math.min(maxBound, rawEnd));

  // Quantize to hour boundaries so cache keys repeat within the same hour
  const start = Math.floor(clampedStart / 3600) * 3600;
  let end = Math.ceil(clampedEnd / 3600) * 3600;

  if (end - start > EIGHT_DAYS_SEC) {
    end = start + EIGHT_DAYS_SEC;
  }

  if (end <= start) {
    return NextResponse.json({ error: 'Invalid start/end parameters' }, { status: 400 });
  }

  try {
    const entries = await getWeeklyAiringSchedule(start, end);
    return NextResponse.json({ entries });
  } catch (err) {
    console.error('[api/schedule] failed:', err);
    return NextResponse.json({ error: 'Failed to fetch schedule' }, { status: 502 });
  }
}
