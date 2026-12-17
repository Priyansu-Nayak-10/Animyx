import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeEqual } from '@/lib/security';
import {
  getActiveTelegramMap,
  runDailyJob,
  runEpisodesJob,
} from '@/lib/notifications/cronRunner';

export const dynamic = 'force-dynamic';
// Vercel Hobby configurable serverless maxDuration is 60s
export const maxDuration = 60;

function isProductionCronRuntime(): boolean {
  return (
    process.env.VERCEL_ENV === 'production' ||
    process.env.APP_ENV === 'production'
  );
}

async function handleCron(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const auth = req.headers.get('authorization')?.trim();
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(req.url);
  const job = url.searchParams.get('job') ?? 'episodes';
  const admin = createAdminClient();

  // Safety guard: Local and Vercel Preview deployments must never write shared DB state
  // (alerts, anime_watch_state, release_follows) or message normal production users.
  if (!isProductionCronRuntime()) {
    const devMap = await getActiveTelegramMap(admin, 'dev');
    return NextResponse.json({
      ok: true,
      dryRun: true,
      job,
      devRecipients: devMap.size,
      reason: 'Non-production runtime: skipped DB writes and Telegram sends',
    });
  }

  const tgMap = await getActiveTelegramMap(admin);

  if (job === 'daily') {
    const daily = await runDailyJob(admin, tgMap);
    return NextResponse.json({ ok: true, job: 'daily', ...daily });
  }

  if (job === 'all') {
    const episodes = await runEpisodesJob(admin, tgMap);
    const daily = await runDailyJob(admin, tgMap);
    return NextResponse.json({ ok: true, job: 'all', episodes, daily });
  }

  const episodes = await runEpisodesJob(admin, tgMap);
  return NextResponse.json({ ok: true, job: 'episodes', ...episodes });
}

export async function POST(req: Request) {
  return handleCron(req);
}

export async function GET(req: Request) {
  return handleCron(req);
}
