import crypto from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminUserId } from '@/lib/auth/roles';
import { escapeTelegramHtml, sendTelegramAlert } from '@/lib/notifications/telegram';

const WARNING_COOLDOWN_MS = 6 * 60 * 60 * 1000;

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

export async function maybeSendFailureWarning(params: {
  admin: ReturnType<typeof createAdminClient>;
  runId: number | null;
  job: 'episodes' | 'daily' | 'all';
  status: 'success' | 'failed';
  alertsSent: number;
  alertsFailed: number;
  errorMessage: string | null;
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

  const { data: devLinks } = await params.admin
    .from('telegram_links')
    .select('user_id, chat_id')
    .eq('bot_env', 'dev')
    .eq('send_enabled', true)
    .not('chat_id', 'is', null);

  const adminLinks = (devLinks ?? []).filter((r) => isAdminUserId(r.user_id as string));
  if (adminLinks.length === 0) {
    return { warned: false, reason: 'no_admin_dev_link' };
  }

  const label = params.status === 'failed' ? 'Job failed' : 'Alert send failure';
  const htmlMessage = [
    `<b>⚠️ Animyx Cron Warning (${escapeTelegramHtml(label)})</b>`,
    `• Job: <code>${escapeTelegramHtml(params.job)}</code>`,
    `• Alerts sent: ${params.alertsSent} | Failed: ${params.alertsFailed}`,
    `• Error: <code>${escapeTelegramHtml(sanitized)}</code>`,
    '<i>Same error is muted for 6 hours.</i>',
  ].join('\n');

  let anySent = false;
  for (const link of adminLinks) {
    const res = await sendTelegramAlert({
      userId: link.user_id as string,
      chatId: link.chat_id as string,
      botEnv: 'dev',
      htmlMessage,
    }).catch(() => ({ ok: false }));
    if (res.ok) anySent = true;
  }

  if (anySent && params.runId !== null) {
    await params.admin
      .from('cron_job_runs')
      .update({
        error_fingerprint: fingerprint,
        warned_at: new Date().toISOString(),
      })
      .eq('id', params.runId);
  }

  return { warned: anySent };
}
