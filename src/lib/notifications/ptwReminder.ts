import type { createAdminClient } from '@/lib/supabase/admin';
import {
  escapeTelegramHtml,
  getAppBaseUrl,
  sendTelegramAlert,
} from '@/lib/notifications/telegram';
import {
  getLocalDateParts,
  isInQuietHours,
  quietEndUtc,
  resolveValidTimezone,
} from '@/lib/notifications/quietHours';
import type { TelegramRecipient } from '@/lib/notifications/cronRunner';
import { logNotificationError } from '@/lib/notifications/errorLog';

export const PTW_REMINDER_HOUR_LOCAL = 9;
export const PTW_REMINDER_START_YEAR = 2027;
const MAX_TITLES_IN_MESSAGE = 5;

export interface PtwProfile {
  id: string;
  timezone: string | null;
  notify_ptw_monthly: boolean | null;
  last_ptw_reminder_at: string | null;
  quiet_start_hour?: number | null;
  quiet_end_hour?: number | null;
}

export function isPtwReminderEnabled(): boolean {
  return process.env.ENABLE_PTW_MONTHLY_REMINDER === 'true';
}

function isMissingColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = err.code ?? '';
  const msg = (err.message ?? '').toLowerCase();
  return code === '42703' || msg.includes('does not exist') || msg.includes('could not find');
}

export function shouldSendPtwReminderNow(nowMs: number, profile: PtwProfile): boolean {
  if (profile.notify_ptw_monthly === false) return false;

  const tz = resolveValidTimezone(profile.timezone);
  const local = getLocalDateParts(nowMs, tz);
  if (local.year < PTW_REMINDER_START_YEAR) return false;
  if (local.day === 1 && local.hour < PTW_REMINDER_HOUR_LOCAL) return false;

  const currentMonthKey = `${local.year}-${String(local.month).padStart(2, '0')}`;
  if (profile.last_ptw_reminder_at) {
    const lastMs = Date.parse(profile.last_ptw_reminder_at);
    if (!Number.isNaN(lastMs)) {
      const lastLocal = getLocalDateParts(lastMs, tz);
      const lastMonthKey = `${lastLocal.year}-${String(lastLocal.month).padStart(2, '0')}`;
      if (lastMonthKey === currentMonthKey) return false;
    }
  }

  return true;
}

export async function runPtwMonthlyReminder(
  admin: ReturnType<typeof createAdminClient>,
  tgMap: Map<string, TelegramRecipient>,
  deps: {
    nowMs?: () => number;
    sendAlert?: typeof sendTelegramAlert;
    dryRun?: boolean;
  } = {},
): Promise<{
  dryRun: boolean;
  checked: number;
  wouldSend: number;
  sent: number;
  deferred: number;
  skipped: number;
  failed: number;
}> {
  const nowMs = deps.nowMs ?? (() => Date.now());
  const dryRun = deps.dryRun ?? !isPtwReminderEnabled();
  const sendAlert = deps.sendAlert ?? sendTelegramAlert;

  const { data: profiles, error: profileErr } = await admin
    .from('profiles')
    .select('id, timezone, notify_ptw_monthly, last_ptw_reminder_at, quiet_start_hour, quiet_end_hour');

  if (profileErr) {
    if (isMissingColumnError(profileErr)) {
      console.warn('[ptw-reminder] Migration 0022 not applied yet; skipping');
      return { dryRun, checked: 0, wouldSend: 0, sent: 0, deferred: 0, skipped: 0, failed: 0 };
    }
    throw new Error(profileErr.message);
  }

  const eligible = (profiles ?? []).filter((p) => {
    const uid = p.id as string;
    return tgMap.has(uid) && shouldSendPtwReminderNow(nowMs(), p as PtwProfile);
  });

  if (eligible.length === 0) {
    if (dryRun) {
      console.info('[ptw-reminder] dry-run: checked=0, eligible=0');
    }
    return { dryRun, checked: 0, wouldSend: 0, sent: 0, deferred: 0, skipped: 0, failed: 0 };
  }

  const titlesByUser = new Map<string, string[]>();
  const eligibleIds = eligible.map((p) => p.id as string);
  const CHUNK_SIZE = 200;
  for (let i = 0; i < eligibleIds.length; i += CHUNK_SIZE) {
    const chunk = eligibleIds.slice(i, i + CHUNK_SIZE);
    const { data: rows } = await admin
      .from('library_entries')
      .select('user_id, anilist_id, title')
      .in('user_id', chunk)
      .eq('status', 'plan_to_watch')
      .order('updated_at', { ascending: false });
    for (const row of rows ?? []) {
      const uid = row.user_id as string;
      const list = titlesByUser.get(uid) ?? [];
      const title =
        typeof row.title === 'string' && row.title.trim()
          ? row.title.trim()
          : `Anime #${row.anilist_id}`;
      list.push(title);
      titlesByUser.set(uid, list);
    }
  }

  if (dryRun) {
    let wouldSend = 0;
    let skipped = 0;
    for (const p of eligible) {
      const list = titlesByUser.get(p.id as string) ?? [];
      if (list.length === 0) skipped += 1;
      else wouldSend += 1;
    }
    console.info(
      `[ptw-reminder] dry-run: checked=${eligible.length}, wouldSend=${wouldSend}, skipped=${skipped}`,
    );
    return { dryRun: true, checked: eligible.length, wouldSend, sent: 0, deferred: 0, skipped, failed: 0 };
  }

  const appUrl = getAppBaseUrl();
  let sent = 0;
  let deferred = 0;
  let skipped = 0;
  let failed = 0;

  for (const p of eligible) {
    const userId = p.id as string;
    const titles = titlesByUser.get(userId) ?? [];
    if (titles.length === 0) {
      skipped += 1;
      continue;
    }

    try {
      const recipient = tgMap.get(userId)!;
      const tz = resolveValidTimezone(p.timezone as string | null);
      const now = nowMs();
      const local = getLocalDateParts(now, tz);
      const monthKey = `${local.year}-${String(local.month).padStart(2, '0')}`;
      const dedupeKey = `ptw-${monthKey}`;

      const shown = titles.slice(0, MAX_TITLES_IN_MESSAGE);
      const remaining = titles.length - shown.length;
      const lines = shown.map((t) => `• ${escapeTelegramHtml(t)}`);
      if (remaining > 0) {
        lines.push(`<i>…and ${remaining} more in your library</i>`);
      }

      const libraryUrl = `${appUrl}/library?status=plan_to_watch`;
      const htmlMessage = [
        `<b>📌 Plan to Watch Monthly Reminder</b>`,
        `You have ${titles.length} ${titles.length === 1 ? 'show' : 'shows'} waiting in your Plan to Watch list:`,
        '',
        ...lines,
        '',
        `<a href="${escapeTelegramHtml(libraryUrl)}">Open Plan to Watch</a>`,
      ].join('\n');

      const nowIso = new Date(now).toISOString();

      if (
        isInQuietHours(
          now,
          tz,
          p.quiet_start_hour as number | null,
          p.quiet_end_hour as number | null,
        )
      ) {
        const deliverAfter = quietEndUtc(
          now,
          tz,
          p.quiet_start_hour as number,
          p.quiet_end_hour as number,
        );
        const { error: qErr } = await admin
          .from('alerts')
          .insert({
            user_id: userId,
            type: 'release_day',
            anilist_id: 0,
            title: 'Plan to Watch Monthly Reminder',
            message: `You have ${titles.length} anime in Plan to Watch.`,
            dedupe_key: dedupeKey,
            bot_env: recipient.botEnv,
            status: 'pending',
            attempts: 0,
            claimed_at: null,
            deliver_after: deliverAfter,
            payload: { htmlCaption: htmlMessage },
          })
          .select('id')
          .maybeSingle();
        if (qErr?.code === '23505') {
          skipped += 1;
          continue;
        }
        await admin
          .from('profiles')
          .update({ last_ptw_reminder_at: nowIso })
          .eq('id', userId);
        deferred += 1;
        continue;
      }

      const { data: claimedRow, error: claimErr } = await admin
        .from('alerts')
        .insert({
          user_id: userId,
          type: 'release_day',
          anilist_id: 0,
          title: 'Plan to Watch Monthly Reminder',
          message: `You have ${titles.length} anime in Plan to Watch.`,
          dedupe_key: dedupeKey,
          bot_env: recipient.botEnv,
          status: 'pending',
          attempts: 1,
          claimed_at: nowIso,
          payload: { htmlCaption: htmlMessage },
        })
        .select('id')
        .single();

      if (claimErr?.code === '23505' || !claimedRow?.id) {
        skipped += 1;
        continue;
      }

      const res = await sendAlert({
        userId,
        chatId: recipient.chatId,
        botEnv: recipient.botEnv,
        htmlMessage,
      }).catch((err) => ({ ok: false, error: err instanceof Error ? err.message : String(err) }));

      if (res.ok) {
        sent += 1;
        await Promise.all([
          admin
            .from('alerts')
            .update({ status: 'sent', sent_at: nowIso, last_error: null })
            .eq('id', claimedRow.id),
          admin
            .from('profiles')
            .update({ last_ptw_reminder_at: nowIso })
            .eq('id', userId),
        ]);
      } else {
        failed += 1;
        await admin
          .from('alerts')
          .update({
            status: 'failed',
            last_error: (res.error || 'PTW reminder send failed').slice(0, 500),
          })
          .eq('id', claimedRow.id);
        void logNotificationError({
          admin,
          source: 'ptw-reminder',
          job: 'digest',
          message: res.error || 'PTW reminder send failed',
        });
      }
    } catch (err) {
      failed += 1;
      void logNotificationError({
        admin,
        source: 'ptw-reminder',
        job: 'digest',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { dryRun: false, checked: eligible.length, wouldSend: sent + deferred, sent, deferred, skipped, failed };
}
