import crypto from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminUserId } from '@/lib/auth/roles';
import { escapeTelegramHtml, sendTelegramAlert } from '@/lib/notifications/telegram';

const WARNING_COOLDOWN_MS = 6 * 60 * 60 * 1000;
const SPIKE_403_THRESHOLD = 5;
const SPIKE_403_WINDOW_MS = 60 * 60 * 1000;
export const EPISODES_OVERDUE_MS = 2 * 60 * 60 * 1000;
export const DAILY_OVERDUE_MS = 26 * 60 * 60 * 1000;
export const SEQUELS_OVERDUE_MS = 14 * 60 * 60 * 1000;
export const DUBS_OVERDUE_MS = 14 * 60 * 60 * 1000;

export type SendAlertFn = typeof sendTelegramAlert;

export function sanitizeErrorText(raw: string): string {
  return raw
    .replace(/bot\d+:[A-Za-z0-9_-]+/gi, 'bot[REDACTED]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '[ID]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL]')
    .trim()
    .slice(0, 200);
}

export function computeErrorFingerprint(
  job: string,
  status: string,
  sanitizedError: string,
): string {
  const normalized = sanitizedError.replace(/\d+/g, '#').toLowerCase();
  return crypto
    .createHash('sha256')
    .update(`${job}:${status}:${normalized}`)
    .digest('hex')
    .slice(0, 16);
}

async function getDevAlertRecipients(
  admin: ReturnType<typeof createAdminClient>,
): Promise<Array<{ userId: string; chatId: string }>> {
  const recipients = new Map<string, string>();
  const devChatId = process.env.DEV_TELEGRAM_CHAT_ID?.trim();
  if (devChatId) {
    recipients.set(devChatId, 'dev-env');
  }

  const { data: devLinks } = await admin
    .from('telegram_links')
    .select('user_id, chat_id')
    .eq('bot_env', 'dev')
    .eq('send_enabled', true)
    .not('chat_id', 'is', null);

  for (const r of devLinks ?? []) {
    const uid = r.user_id as string;
    const cid = r.chat_id as string;
    if (cid && isAdminUserId(uid) && !recipients.has(cid)) {
      recipients.set(cid, uid);
    }
  }

  return Array.from(recipients.entries()).map(([chatId, userId]) => ({ userId, chatId }));
}

async function sendToDevChat(
  admin: ReturnType<typeof createAdminClient>,
  htmlMessage: string,
  sendFn: SendAlertFn = sendTelegramAlert,
): Promise<boolean> {
  const recipients = await getDevAlertRecipients(admin);
  if (recipients.length === 0) return false;

  let anySent = false;
  for (const r of recipients) {
    const res = await sendFn({
      userId: r.userId,
      chatId: r.chatId,
      botEnv: 'dev',
      htmlMessage,
    }).catch(() => ({ ok: false }));
    if (res.ok) anySent = true;
  }
  return anySent;
}

export async function maybeSendFailureWarning(params: {
  admin: ReturnType<typeof createAdminClient>;
  runId: number | null;
  job: 'episodes' | 'daily' | 'sequels' | 'dubs' | 'digest' | 'all';
  status: 'success' | 'failed';
  alertsSent: number;
  alertsFailed: number;
  errorMessage: string | null;
  sendAlert?: SendAlertFn;
}): Promise<{ warned: boolean; reason?: string }> {
  if (params.status !== 'failed' && params.alertsFailed <= 0) {
    return { warned: false, reason: 'no_failure' };
  }

  const sanitized = sanitizeErrorText(
    params.errorMessage || (params.alertsFailed > 0 ? 'One or more alert sends failed' : 'Job failed'),
  );
  const fingerprint = computeErrorFingerprint(params.job, params.status, sanitized);
  const cutoffIso = new Date(Date.now() - WARNING_COOLDOWN_MS).toISOString();

  const { data: recentWarn } = await params.admin
    .from('cron_job_runs')
    .select('id')
    .eq('error_fingerprint', fingerprint)
    .gte('warned_at', cutoffIso)
    .limit(1)
    .maybeSingle();

  if (recentWarn) {
    if (params.runId !== null) {
      await params.admin
        .from('cron_job_runs')
        .update({ error_fingerprint: fingerprint })
        .eq('id', params.runId);
    }
    return { warned: false, reason: 'cooldown_active' };
  }

  const label = params.status === 'failed' ? 'Job failed' : 'Alert send failure';
  const htmlMessage = [
    `<b>⚠️ Animyx Cron Warning (${escapeTelegramHtml(label)})</b>`,
    `• Job: <code>${escapeTelegramHtml(params.job)}</code>`,
    `• Alerts sent: ${params.alertsSent} | Failed: ${params.alertsFailed}`,
    `• Error: <code>${escapeTelegramHtml(sanitized)}</code>`,
    '<i>Same error is muted for 6 hours.</i>',
  ].join('\n');

  const anySent = await sendToDevChat(params.admin, htmlMessage, params.sendAlert);
  if (!anySent) {
    return { warned: false, reason: 'no_dev_recipient' };
  }

  if (params.runId !== null) {
    await params.admin
      .from('cron_job_runs')
      .update({
        error_fingerprint: fingerprint,
        warned_at: new Date().toISOString(),
      })
      .eq('id', params.runId);
  }

  return { warned: true };
}

export async function maybeSend403SpikeAlert(
  admin: ReturnType<typeof createAdminClient>,
  nowMs: number = Date.now(),
  sendAlert: SendAlertFn = sendTelegramAlert,
): Promise<{ alerted: boolean; count: number }> {
  const cutoffIso = new Date(nowMs - SPIKE_403_WINDOW_MS).toISOString();
  const { count } = await admin
    .from('telegram_403_events')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', cutoffIso);

  const eventCount = count ?? 0;
  if (eventCount < SPIKE_403_THRESHOLD) {
    return { alerted: false, count: eventCount };
  }

  const { data: state } = await admin
    .from('cron_observability_state')
    .select('last_alerted_at')
    .eq('key', 'spike_403')
    .maybeSingle();

  const lastAlertedMs = state?.last_alerted_at ? Date.parse(state.last_alerted_at as string) : 0;
  if (nowMs - lastAlertedMs < SPIKE_403_WINDOW_MS) {
    return { alerted: false, count: eventCount };
  }

  const htmlMessage = [
    '<b>🚨 Animyx Telegram 403 Spike</b>',
    `• Blocked/deleted chats in last 1h: <b>${eventCount}</b>`,
    '• Affected links were automatically marked inactive.',
  ].join('\n');

  const sent = await sendToDevChat(admin, htmlMessage, sendAlert);
  if (sent) {
    const nowIso = new Date(nowMs).toISOString();
    await admin.from('cron_observability_state').upsert(
      {
        key: 'spike_403',
        is_alerting: true,
        last_alerted_at: nowIso,
        updated_at: nowIso,
      },
      { onConflict: 'key' },
    );
  }

  return { alerted: sent, count: eventCount };
}

export async function sendDailyHealthSummary(
  admin: ReturnType<typeof createAdminClient>,
  dailySkipped: number,
  nowMs: number = Date.now(),
  sendAlert: SendAlertFn = sendTelegramAlert,
): Promise<{ sent: boolean; reason?: string }> {
  const todayUtc = new Date(nowMs).toISOString().slice(0, 10);
  const { data: state } = await admin
    .from('cron_observability_state')
    .select('last_sent_date')
    .eq('key', 'daily_summary')
    .maybeSingle();

  if (state?.last_sent_date === todayUtc) {
    return { sent: false, reason: 'already_sent_today' };
  }

  const since24h = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();
  const [
    { data: runs24h },
    { count: linkedCount },
    { data: lastEpRun },
    { data: lastDailyRun },
  ] = await Promise.all([
    admin
      .from('cron_job_runs')
      .select('alerts_sent, alerts_failed')
      .gte('started_at', since24h),
    admin
      .from('telegram_links')
      .select('user_id', { count: 'exact', head: true })
      .eq('send_enabled', true)
      .not('chat_id', 'is', null),
    admin
      .from('cron_job_runs')
      .select('finished_at, started_at')
      .in('job', ['episodes', 'all'])
      .eq('status', 'success')
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin
      .from('cron_job_runs')
      .select('finished_at, started_at')
      .in('job', ['daily', 'all'])
      .eq('status', 'success')
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  let sent24h = 0;
  let failed24h = 0;
  for (const r of runs24h ?? []) {
    sent24h += (r.alerts_sent as number) ?? 0;
    failed24h += (r.alerts_failed as number) ?? 0;
  }

  const lastEpTime = (lastEpRun?.finished_at ?? lastEpRun?.started_at ?? 'Never') as string;
  const lastDailyTime = (lastDailyRun?.finished_at ?? lastDailyRun?.started_at ?? 'Never') as string;

  const htmlMessage = [
    `<b>📊 Animyx Daily Health Summary (${escapeTelegramHtml(todayUtc)} UTC)</b>`,
    `• Alerts sent (24h): <b>${sent24h}</b>`,
    `• Alerts failed (24h): <b>${failed24h}</b>`,
    `• Daily batch skipped: <b>${dailySkipped}</b>`,
    `• Active linked users: <b>${linkedCount ?? 0}</b>`,
    `• Last episodes run: <code>${escapeTelegramHtml(lastEpTime)}</code>`,
    `• Last daily run: <code>${escapeTelegramHtml(lastDailyTime)}</code>`,
  ].join('\n');

  const ok = await sendToDevChat(admin, htmlMessage, sendAlert);
  if (ok) {
    const nowIso = new Date(nowMs).toISOString();
    await admin.from('cron_observability_state').upsert(
      {
        key: 'daily_summary',
        last_sent_date: todayUtc,
        updated_at: nowIso,
      },
      { onConflict: 'key' },
    );
  }
  return { sent: ok };
}

export async function runWatchdogCheck(
  admin: ReturnType<typeof createAdminClient>,
  nowMs: number = Date.now(),
  sendAlert: SendAlertFn = sendTelegramAlert,
): Promise<{
  episodesOverdue: boolean;
  dailyOverdue: boolean;
  sequelsOverdue: boolean;
  dubsOverdue: boolean;
  alertsSent: number;
  recoveriesSent: number;
}> {
  const checks: Array<{
    key: string;
    label: string;
    jobs: string[];
    overdueMs: number;
  }> = [
    {
      key: 'watchdog_episodes',
      label: 'Episodes Cron',
      jobs: ['episodes', 'all'],
      overdueMs: EPISODES_OVERDUE_MS,
    },
    {
      key: 'watchdog_daily',
      label: 'Daily Cron',
      jobs: ['daily', 'all'],
      overdueMs: DAILY_OVERDUE_MS,
    },
    {
      key: 'watchdog_sequels',
      label: 'Sequels Cron',
      jobs: ['sequels', 'all'],
      overdueMs: SEQUELS_OVERDUE_MS,
    },
    {
      key: 'watchdog_dubs',
      label: 'Dubs Cron',
      jobs: ['dubs', 'all'],
      overdueMs: DUBS_OVERDUE_MS,
    },
  ];

  let episodesOverdue = false;
  let dailyOverdue = false;
  let sequelsOverdue = false;
  let dubsOverdue = false;
  let alertsSent = 0;
  let recoveriesSent = 0;
  const nowIso = new Date(nowMs).toISOString();

  for (const check of checks) {
    const [{ data: lastSuccess }, { data: state }] = await Promise.all([
      admin
        .from('cron_job_runs')
        .select('finished_at, started_at')
        .in('job', check.jobs)
        .eq('status', 'success')
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin
        .from('cron_observability_state')
        .select('is_alerting')
        .eq('key', check.key)
        .maybeSingle(),
    ]);

    const lastSuccessIso = (lastSuccess?.finished_at ?? lastSuccess?.started_at ?? null) as string | null;
    const lastSuccessMs = lastSuccessIso ? Date.parse(lastSuccessIso) : 0;
    const isOverdue = !lastSuccessMs || nowMs - lastSuccessMs > check.overdueMs;
    const wasAlerting = Boolean(state?.is_alerting);

    if (check.key === 'watchdog_episodes') episodesOverdue = isOverdue;
    if (check.key === 'watchdog_daily') dailyOverdue = isOverdue;
    if (check.key === 'watchdog_sequels') sequelsOverdue = isOverdue;
    if (check.key === 'watchdog_dubs') dubsOverdue = isOverdue;

    if (isOverdue && !wasAlerting) {
      const ageLabel = lastSuccessMs
        ? `${Math.round((nowMs - lastSuccessMs) / 60_000)} min ago`
        : 'never succeeded';
      const msg = [
        `<b>🚨 Animyx Watchdog: ${escapeTelegramHtml(check.label)} Overdue</b>`,
        `• Last successful run: <code>${escapeTelegramHtml(lastSuccessIso ?? 'None')}</code> (${escapeTelegramHtml(ageLabel)})`,
        '• Check GitHub Actions and Vercel logs.',
      ].join('\n');
      const sent = await sendToDevChat(admin, msg, sendAlert);
      if (sent) {
        alertsSent += 1;
        await admin.from('cron_observability_state').upsert(
          {
            key: check.key,
            is_alerting: true,
            last_alerted_at: nowIso,
            updated_at: nowIso,
          },
          { onConflict: 'key' },
        );
      }
    } else if (!isOverdue && wasAlerting) {
      const msg = [
        `<b>✅ Animyx Watchdog: ${escapeTelegramHtml(check.label)} Recovered</b>`,
        `• Last successful run: <code>${escapeTelegramHtml(lastSuccessIso ?? nowIso)}</code>`,
      ].join('\n');
      const sent = await sendToDevChat(admin, msg, sendAlert);
      if (sent) {
        recoveriesSent += 1;
        await admin.from('cron_observability_state').upsert(
          {
            key: check.key,
            is_alerting: false,
            last_recovered_at: nowIso,
            updated_at: nowIso,
          },
          { onConflict: 'key' },
        );
      }
    }
  }

  return {
    episodesOverdue,
    dailyOverdue,
    sequelsOverdue,
    dubsOverdue,
    alertsSent,
    recoveriesSent,
  };
}
