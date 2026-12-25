import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeEqual } from '@/lib/security';
import {
  getActiveTelegramMap,
  runDailyJob,
  runDubsJob,
  runEpisodesJob,
  runSequelsJob,
  type SendPhotoFn,
} from '@/lib/notifications/cronRunner';
import { sendTelegramPhoto } from '@/lib/notifications/telegram';
import {
  maybeSend403SpikeAlert,
  maybeSendFailureWarning,
  sendDailyHealthSummary,
} from '@/lib/notifications/failureWarning';
import { logNotificationError, pruneOldErrorLogs } from '@/lib/notifications/errorLog';
import { acquireCronLock, releaseCronLock, type CronLease } from '@/lib/notifications/cronLock';

export const dynamic = 'force-dynamic';
// Vercel Hobby configurable serverless maxDuration is 60s
export const maxDuration = 60;

function isProductionCronRuntime(): boolean {
  return (
    process.env.VERCEL_ENV === 'production' ||
    process.env.APP_ENV === 'production'
  );
}

type CronCheckJob = 'episodes' | 'daily' | 'sequels' | 'dubs' | 'all';
type CronCheckLockJob = 'episodes' | 'daily' | 'sequels' | 'dubs';

function normalizeJobName(raw: string | null): CronCheckJob {
  if (raw === 'daily' || raw === 'sequels' || raw === 'dubs' || raw === 'all') return raw;
  return 'episodes';
}

async function handleCron(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const auth = req.headers.get('authorization')?.trim();
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(req.url);
  const job = normalizeJobName(url.searchParams.get('job'));
  const admin = createAdminClient();

  // Safety guard: Local and Vercel Preview deployments must never write shared DB state
  // (alerts, anime_watch_state, release_follows, cron_job_runs) or message normal users.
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

  const lockNames: CronCheckLockJob[] =
    job === 'all' ? ['episodes', 'daily', 'sequels', 'dubs'] : [job];
  const acquiredLeases: Array<{ job: CronCheckLockJob; lease: CronLease }> = [];

  for (const lockName of lockNames) {
    const lease = await acquireCronLock(admin, lockName);
    if (!lease.acquired) {
      for (const prev of acquiredLeases) {
        await releaseCronLock(admin, prev.job, prev.lease);
      }
      return NextResponse.json({
        ok: true,
        skipped: true,
        reason: 'locked',
        job,
      });
    }
    acquiredLeases.push({ job: lockName, lease });
  }

  const { data: runRow } = await admin
    .from('cron_job_runs')
    .insert({ job, status: 'running' })
    .select('id')
    .maybeSingle();
  const runId = (runRow?.id as number | undefined) ?? null;

  let alertsFailed = 0;
  let lastSendError: string | null = null;

  const trackedSendPhoto: SendPhotoFn = async (params) => {
    try {
      const res = await sendTelegramPhoto(params);
      if (!res.ok) {
        alertsFailed += 1;
        if (!lastSendError && res.error) {
          lastSendError = res.error.slice(0, 300);
        }
      }
      return res;
    } catch (err) {
      alertsFailed += 1;
      if (!lastSendError) {
        lastSendError = (err instanceof Error ? err.message : String(err)).slice(0, 300);
      }
      throw err;
    }
  };

  try {
    const tgMap = await getActiveTelegramMap(admin);
    const deps = { sendPhoto: trackedSendPhoto };

    if (job === 'daily') {
      const daily = await runDailyJob(admin, tgMap, deps);
      if (runId !== null) {
        await admin
          .from('cron_job_runs')
          .update({
            status: 'success',
            finished_at: new Date().toISOString(),
            alerts_sent: daily.sent,
            alerts_failed: alertsFailed,
            summary: daily,
            error_message: lastSendError,
          })
          .eq('id', runId);
      }
      await Promise.all([
        maybeSendFailureWarning({
          admin,
          runId,
          job: 'daily',
          status: 'success',
          alertsSent: daily.sent,
          alertsFailed,
          errorMessage: lastSendError,
        }).catch(() => null),
        maybeSend403SpikeAlert(admin).catch(() => null),
        sendDailyHealthSummary(admin, daily.skipped).catch(() => null),
        pruneOldErrorLogs(admin).catch(() => 0),
      ]);
      return NextResponse.json({ ok: true, job: 'daily', ...daily, alertsFailed });
    }

    if (job === 'sequels') {
      const sequels = await runSequelsJob(admin, tgMap, deps);
      if (runId !== null) {
        await admin
          .from('cron_job_runs')
          .update({
            status: 'success',
            finished_at: new Date().toISOString(),
            alerts_sent: sequels.sent,
            alerts_failed: alertsFailed,
            summary: sequels,
            error_message: lastSendError,
          })
          .eq('id', runId);
      }
      await Promise.all([
        maybeSendFailureWarning({
          admin,
          runId,
          job: 'sequels',
          status: 'success',
          alertsSent: sequels.sent,
          alertsFailed,
          errorMessage: lastSendError,
        }).catch(() => null),
        maybeSend403SpikeAlert(admin).catch(() => null),
      ]);
      return NextResponse.json({ ok: true, job: 'sequels', ...sequels, alertsFailed });
    }

    if (job === 'dubs') {
      const dubs = await runDubsJob(admin, tgMap, deps);
      if (runId !== null) {
        await admin
          .from('cron_job_runs')
          .update({
            status: 'success',
            finished_at: new Date().toISOString(),
            alerts_sent: dubs.sent,
            alerts_failed: alertsFailed,
            summary: dubs,
            error_message: lastSendError,
          })
          .eq('id', runId);
      }
      await Promise.all([
        maybeSendFailureWarning({
          admin,
          runId,
          job: 'dubs',
          status: 'success',
          alertsSent: dubs.sent,
          alertsFailed,
          errorMessage: lastSendError,
        }).catch(() => null),
        maybeSend403SpikeAlert(admin).catch(() => null),
      ]);
      return NextResponse.json({ ok: true, job: 'dubs', ...dubs, alertsFailed });
    }

    if (job === 'all') {
      const episodes = await runEpisodesJob(admin, tgMap, deps);
      const daily = await runDailyJob(admin, tgMap, deps);
      const sequels = await runSequelsJob(admin, tgMap, deps);
      const dubs = await runDubsJob(admin, tgMap, deps);
      const totalSent = episodes.sent + daily.sent + sequels.sent + dubs.sent;
      const summary = { episodes, daily, sequels, dubs };
      if (runId !== null) {
        await admin
          .from('cron_job_runs')
          .update({
            status: 'success',
            finished_at: new Date().toISOString(),
            alerts_sent: totalSent,
            alerts_failed: alertsFailed,
            summary,
            error_message: lastSendError,
          })
          .eq('id', runId);
      }
      await Promise.all([
        maybeSendFailureWarning({
          admin,
          runId,
          job: 'all',
          status: 'success',
          alertsSent: totalSent,
          alertsFailed,
          errorMessage: lastSendError,
        }).catch(() => null),
        maybeSend403SpikeAlert(admin).catch(() => null),
        sendDailyHealthSummary(admin, daily.skipped).catch(() => null),
        pruneOldErrorLogs(admin).catch(() => 0),
      ]);
      return NextResponse.json({ ok: true, job: 'all', episodes, daily, sequels, dubs, alertsFailed });
    }

    const episodes = await runEpisodesJob(admin, tgMap, deps);
    if (runId !== null) {
      await admin
        .from('cron_job_runs')
        .update({
          status: 'success',
          finished_at: new Date().toISOString(),
          alerts_sent: episodes.sent,
          alerts_failed: alertsFailed,
          summary: episodes,
          error_message: lastSendError,
        })
        .eq('id', runId);
    }
    await Promise.all([
      maybeSendFailureWarning({
        admin,
        runId,
        job: 'episodes',
        status: 'success',
        alertsSent: episodes.sent,
        alertsFailed,
        errorMessage: lastSendError,
      }).catch(() => null),
      maybeSend403SpikeAlert(admin).catch(() => null),
    ]);
    return NextResponse.json({ ok: true, job: 'episodes', ...episodes, alertsFailed });
  } catch (err) {
    const errMsg = (err instanceof Error ? err.message : String(err)).slice(0, 500);
    void logNotificationError({
      admin,
      source: 'api/cron/check',
      job,
      message: errMsg,
      context: { alertsFailed },
    });
    if (runId !== null) {
      await admin
        .from('cron_job_runs')
        .update({
          status: 'failed',
          finished_at: new Date().toISOString(),
          alerts_failed: alertsFailed,
          error_message: errMsg,
        })
        .eq('id', runId);
    }
    await maybeSendFailureWarning({
      admin,
      runId,
      job,
      status: 'failed',
      alertsSent: 0,
      alertsFailed,
      errorMessage: errMsg,
    }).catch(() => null);
    return NextResponse.json({ ok: false, job, error: 'Cron job failed' }, { status: 500 });
  } finally {
    for (const item of acquiredLeases) {
      await releaseCronLock(admin, item.job, item.lease);
    }
  }
}

export async function POST(req: Request) {
  return handleCron(req);
}

export async function GET(req: Request) {
  return handleCron(req);
}
