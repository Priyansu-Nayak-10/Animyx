import { NextRequest, NextResponse } from 'next/server';
import { getDubStatusMapStrict } from '@/lib/dubs/mydublist';
import { checkRateLimit } from '@/lib/rateLimit';

const MAX_BATCH_IDS = 100;

export async function GET(req: NextRequest) {
  const limited = checkRateLimit(req, { scope: 'dubs', limit: 60, windowMs: 60_000 });
  if (limited) return limited;
  const rawIds = req.nextUrl.searchParams.get('ids') ?? '';
  const ids = rawIds
    .split(',')
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(0, MAX_BATCH_IDS);

  if (ids.length === 0) {
    return NextResponse.json({ statuses: {} });
  }

  const result = await getDubStatusMapStrict(ids);
  if (!result.ok) {
    return NextResponse.json(
      { error: 'Dub data temporarily unavailable', statuses: {} },
      {
        status: 503,
        headers: {
          'Cache-Control': 'no-store',
        },
      },
    );
  }

  return NextResponse.json(
    { statuses: result.statuses },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      },
    },
  );
}
