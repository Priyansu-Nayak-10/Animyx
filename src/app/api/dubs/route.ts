import { NextRequest, NextResponse } from 'next/server';
import { getDubStatusMap } from '@/lib/dubs/mydublist';

const MAX_BATCH_IDS = 100;

export async function GET(req: NextRequest) {
  const rawIds = req.nextUrl.searchParams.get('ids') ?? '';
  const ids = rawIds
    .split(',')
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(0, MAX_BATCH_IDS);

  if (ids.length === 0) {
    return NextResponse.json({ statuses: {} });
  }

  const statuses = await getDubStatusMap(ids);
  return NextResponse.json(
    { statuses },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      },
    },
  );
}
