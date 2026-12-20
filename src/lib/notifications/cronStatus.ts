import { createAdminClient } from '@/lib/supabase/admin';
import { escapeTelegramHtml } from '@/lib/notifications/telegram';

interface CronRunRow {
  id: number;
  job: string;
  status: string;
  started_at: string;
  finished_at: string | null;
  alerts_sent: number;
  alerts_failed: number;
  error_message: string | null;
}

function formatRunTime(iso: string | null, timeZone: string): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function resolveTimezone(raw?: string | null): string {
  const tz = raw?.trim();
  if (!tz) return 'UTC';
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

export async function buildCronStatusHtml(adminUserId: string): Promise<string> {
  const admin = createAdminClient();

  const [profileRes, { data: lastRuns }, { data: lastSuccessRuns }] = await Promise.all([
    adminUserId
      ? admin.from('profiles').select('timezone').eq('id', adminUserId).maybeSingle()
      : Promise.resolve({ data: null }),
    admin
      .from('cron_job_runs')
      .select('id, job, status, started_at, finished_at, alerts_sent, alerts_failed, error_message')
      .order('started_at', { ascending: false })
      .limit(1),
    admin
      .from('cron_job_runs')
      .select('id, job, status, started_at, finished_at, alerts_sent, alerts_failed, error_message')
      .eq('status', 'success')
      .order('started_at', { ascending: false })
      .limit(1),
  ]);

  const timeZone = resolveTimezone(profileRes.data?.timezone as string | null);
  const lastRun = (lastRuns?.[0] as CronRunRow | undefined) ?? null;
  const lastSuccess = (lastSuccessRuns?.[0] as CronRunRow | undefined) ?? null;

  if (!lastRun) {
    return (
      `<b>Animyx Cron Status (${escapeTelegramHtml(timeZone)})</b>\n\n` +
      'No production cron runs have been recorded yet.'
    );
  }

  const statusEmoji =
    lastRun.status === 'success' ? '✅' : lastRun.status === 'failed' ? '❌' : '⏳';

  const lines = [
    `<b>Animyx Cron Status (${escapeTelegramHtml(timeZone)})</b>`,
    '',
    `<b>Last Run:</b> ${statusEmoji} ${escapeTelegramHtml(lastRun.status)} (<code>${escapeTelegramHtml(lastRun.job)}</code>)`,
    `• Time: ${escapeTelegramHtml(formatRunTime(lastRun.finished_at ?? lastRun.started_at, timeZone))}`,
    `• Alerts sent: ${lastRun.alerts_sent}`,
    `• Failures: ${lastRun.alerts_failed}`,
  ];

  if (lastRun.error_message) {
    lines.push(`• Error: <code>${escapeTelegramHtml(lastRun.error_message.slice(0, 200))}</code>`);
  }

  lines.push('');
  if (lastSuccess) {
    lines.push(
      `<b>Last Successful Run:</b> ✅ <code>${escapeTelegramHtml(lastSuccess.job)}</code> at ${escapeTelegramHtml(formatRunTime(lastSuccess.finished_at ?? lastSuccess.started_at, timeZone))} (sent: ${lastSuccess.alerts_sent}, failed: ${lastSuccess.alerts_failed})`,
    );
  } else {
    lines.push('<b>Last Successful Run:</b> None recorded yet');
  }

  return lines.join('\n');
}
