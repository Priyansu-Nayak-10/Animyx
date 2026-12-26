import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeEqual } from '@/lib/security';
import { getActiveTelegramMap } from '@/lib/notifications/cronRunner';
import { runDigestJob } from '@/lib/notifications/digest';
import { runPtwMonthlyReminder } from '@/lib/notifications/ptwReminder';
import { logNotificationError } from '@/lib/notifications/errorLog';
import { acquireCronLock, releaseCronLock } from '@/lib/notifications/cronLock';
import { maybeSendFailureWarning } from '@/lib/notifications/failureWarning';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function isProductionCronRuntime(): boolean {
  return (
    process.env.VERCEL_ENV === 'production' ||
    process.env.APP_ENV === 'production'
  );
}

async function handleDigest(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const auth = req.headers.get('authorization')?.trim();
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  if (!isProductionCronRuntime()) {
    return NextResponse.json({
      ok: true,
      dryRun: true,
      job: 'digest',
      reason: 'Non-production runtime: skipped DB writes and Telegram sends',
    });
  }

  const admin = createAdminClient();
  const lease = await acquireCronLock(admin, 'digest');
  if (!lease.acquired) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      reason: 'locked',
      job: 'digest',
    });
  }

  const { data: runRow } = await admin
    .from('cron_job_runs')
    .insert({ job: 'digest', status: 'running' })
    .select('id')
    .maybeSingle();
  const runId = (runRow?.id as number | undefined) ?? null;

  try {
    const tgMap = await getActiveTelegramMap(admin);
    const result = await runDigestJob(admin, tgMap);
    const ptwResult = await runPtwMonthlyReminder(admin, tgMap).catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      void logNotificationError({ admin, source: 'api/cron/digest', job: 'ptw-reminder', message: msg });
      return { dryRun: true, checked: 0, sent: 0, deferred: 0, skipped: 0, failed: 0 };
    });

    if (runId !== null) {
      await admin
        .from('cron_job_runs')
        .update({
          status: 'success',
          finished_at: new Date().toISOString(),
          alerts_sent: result.sent + ptwResult.sent,
          alerts_failed: result.failed + ptwResult.failed,
          summary: { digest: result, ptwReminder: ptwResult },
        })
        .eq('id', runId);
    }

    if (result.failed > 0) {
      await maybeSendFailureWarning({
        admin,
        runId,
        job: 'digest',
        status: 'success',
        alertsSent: result.sent,
        alertsFailed: result.failed,
        errorMessage: `${result.failed} digest send(s) failed`,
      }).catch(() => null);
    }

    return NextResponse.json({ ok: true, job: 'digest', ...result, ptwReminder: ptwResult });
  } catch (err) {
    const errMsg = (err instanceof Error ? err.message : String(err)).slice(0, 500);
    void logNotificationError({ admin, source: 'api/cron/digest', job: 'digest', message: errMsg });
    if (runId !== null) {
      await admin
        .from('cron_job_runs')
        .update({
          status: 'failed',
          finished_at: new Date().toISOString(),
          error_message: errMsg,
        })
        .eq('id', runId);
    }
    return NextResponse.json({ ok: false, job: 'digest', error: 'Digest job failed' }, { status: 500 });
  } finally {
    await releaseCronLock(admin, 'digest', lease);
  }
}

export async function POST(req: Request) {
  return handleDigest(req);
}

export async function GET(req: Request) {
  return handleDigest(req);
}
