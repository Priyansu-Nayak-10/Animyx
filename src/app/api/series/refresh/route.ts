import { NextResponse } from 'next/server';
import { safeEqual } from '@/lib/security';
import { refreshDueSeriesForCron } from '@/lib/series/repository';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function isProductionCronRuntime(): boolean {
  return (
    process.env.VERCEL_ENV === 'production' ||
    process.env.APP_ENV === 'production'
  );
}

async function handleSeriesRefresh(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const auth = req.headers.get('authorization')?.trim();
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  if (!isProductionCronRuntime()) {
    return NextResponse.json({
      ok: true,
      dryRun: true,
      reason: 'Non-production runtime: skipped shared series DB writes',
    });
  }

  try {
    const summary = await refreshDueSeriesForCron();
    return NextResponse.json({ ok: true, ...summary });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Series refresh failed' },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  return handleSeriesRefresh(req);
}

export async function GET(req: Request) {
  return handleSeriesRefresh(req);
}
