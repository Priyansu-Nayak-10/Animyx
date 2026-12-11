import { NextRequest, NextResponse } from 'next/server';
import { getWeeklyAiringSchedule } from '@/lib/anilist/client';
import {
  checkRateLimit,
  getCachedApiResponse,
  setCachedApiResponse,
} from '@/lib/rateLimit';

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

  const cacheKey = `schedule:${start}:${end}`;
  const cached = getCachedApiResponse(cacheKey);
  if (cached) {
    return NextResponse.json(cached, {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=300',
      },
    });
  }

  const limited = checkRateLimit(req, { scope: 'schedule', limit: 15, windowMs: 60_000 });
  if (limited) return limited;

  try {
    const entries = await getWeeklyAiringSchedule(start, end);
    const payload = { entries };
    setCachedApiResponse(cacheKey, payload, 300_000);
    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=300',
      },
    });
  } catch (err) {
    console.error('[api/schedule] failed:', err);
    return NextResponse.json(
      { error: 'Failed to fetch schedule' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
