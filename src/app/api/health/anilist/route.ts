import { NextResponse } from 'next/server';
import { checkAniListHealth } from '@/lib/anilist/client';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const health = await checkAniListHealth();
  return NextResponse.json(health, { status: health.ok ? 200 : 503 });
}
