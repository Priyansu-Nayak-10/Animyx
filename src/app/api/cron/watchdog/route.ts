import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeEqual } from '@/lib/security';
import { runWatchdogCheck } from '@/lib/notifications/failureWarning';
import { logNotificationError } from '@/lib/notifications/errorLog';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function isProductionCronRuntime(): boolean {
  return (
    process.env.VERCEL_ENV === 'production' ||
    process.env.APP_ENV === 'production'
  );
}

async function handleWatchdog(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const auth = req.headers.get('authorization')?.trim();
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  if (!isProductionCronRuntime()) {
    return NextResponse.json({
      ok: true,
      dryRun: true,
      reason: 'Non-production runtime: skipped watchdog check',
    });
  }

  try {
    const admin = createAdminClient();
    const result = await runWatchdogCheck(admin);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[watchdog] failed:', msg);
    void logNotificationError({ source: 'api/cron/watchdog', job: 'watchdog', message: msg });
    return NextResponse.json({ ok: false, error: 'Watchdog check failed' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  return handleWatchdog(req);
}

export async function GET(req: Request) {
  return handleWatchdog(req);
}
