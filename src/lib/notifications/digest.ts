import { createAdminClient } from '@/lib/supabase/admin';
import { readPersistentCache } from '@/lib/anilist/persistentCache';
import type { AiringScheduleEntry } from '@/lib/anilist/types';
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
import { getDayBoundsUnix } from '@/lib/notifications/todaySchedule';
import type { TelegramRecipient } from '@/lib/notifications/cronRunner';
import { logNotificationError } from '@/lib/notifications/errorLog';

export const DIGEST_HOUR_LOCAL = 9;
export const DIGEST_CATCHUP_END_HOUR_LOCAL = 12;
export const DIGEST_TIME_BUDGET_MS = 45_000;

export interface DigestProfile {
  id: string;
  timezone: string | null;
  digest_frequency: string | null;
  last_digest_sent_at: string | null;
  quiet_start_hour?: number | null;
  quiet_end_hour?: number | null;
}

export function shouldSendDigestNow(nowMs: number, profile: DigestProfile): boolean {
  const freq = profile.digest_frequency;
  if (freq !== 'daily' && freq !== 'weekly') return false;

  const tz = resolveValidTimezone(profile.timezone);
  const local = getLocalDateParts(nowMs, tz);
  if (local.hour < DIGEST_HOUR_LOCAL || local.hour >= DIGEST_CATCHUP_END_HOUR_LOCAL) return false;
  if (freq === 'weekly' && local.weekday !== 1) return false;

  if (profile.last_digest_sent_at) {
    const lastMs = Date.parse(profile.last_digest_sent_at);
    if (!Number.isNaN(lastMs)) {
      const lastLocal = getLocalDateParts(lastMs, tz);
      if (lastLocal.dateStr === local.dateStr) return false;
      if (freq === 'weekly' && nowMs - lastMs < 5 * 86400_000) return false;
    }
  }

  return true;
}

export async function runDigestJob(
  admin: ReturnType<typeof createAdminClient>,
  tgMap: Map<string, TelegramRecipient>,
  deps: {
    nowMs?: () => number;
    timeBudgetMs?: number;
    sendAlert?: typeof sendTelegramAlert;
    scheduleEntries?: AiringScheduleEntry[];
  } = {},
): Promise<{ checked: number; sent: number; deferred: number; skipped: number; failed: number }> {
  const nowMs = deps.nowMs ?? (() => Date.now());
  const deadlineMs = nowMs() + (deps.timeBudgetMs ?? DIGEST_TIME_BUDGET_MS);
  const sendAlert = deps.sendAlert ?? sendTelegramAlert;

  const { data: profiles } = await admin
    .from('profiles')
    .select('id, timezone, digest_frequency, last_digest_sent_at, quiet_start_hour, quiet_end_hour')
    .in('digest_frequency', ['daily', 'weekly']);

  const eligible = (profiles ?? []).filter((p) => {
    const uid = p.id as string;
    return tgMap.has(uid) && shouldSendDigestNow(nowMs(), p as DigestProfile);
  });

  if (eligible.length === 0) {
    return { checked: 0, sent: 0, deferred: 0, skipped: 0, failed: 0 };
  }

  let schedule = deps.scheduleEntries;
  if (!schedule) {
    const cached = await readPersistentCache<AiringScheduleEntry[]>(
      'airing_schedule_cache',
      'latest_week',
    );
    schedule = Array.isArray(cached?.data) ? cached.data : [];
  }

  if (schedule.length === 0) {
    return { checked: eligible.length, sent: 0, deferred: 0, skipped: eligible.length, failed: 0 };
  }

  const watchingByUser = new Map<string, Set<number>>();
  const eligibleIds = eligible.map((p) => p.id as string);
  const CHUNK_SIZE = 200;
  for (let i = 0; i < eligibleIds.length; i += CHUNK_SIZE) {
    const chunk = eligibleIds.slice(i, i + CHUNK_SIZE);
    const { data: chunkEntries } = await admin
      .from('library_entries')
      .select('user_id, anilist_id')
      .in('user_id', chunk)
      .eq('status', 'watching');
    for (const row of chunkEntries ?? []) {
      const uid = row.user_id as string;
      let set = watchingByUser.get(uid);
      if (!set) {
        set = new Set<number>();
        watchingByUser.set(uid, set);
      }
      set.add(row.anilist_id as number);
    }
  }

  const appUrl = getAppBaseUrl();
  let sent = 0;
  let deferred = 0;
  let skipped = 0;
  let failed = 0;

  for (const p of eligible) {
    if (nowMs() >= deadlineMs) break;

    const userId = p.id as string;
    try {
      const recipient = tgMap.get(userId)!;
      const tz = resolveValidTimezone(p.timezone as string | null);
      const now = nowMs();
      const isWeekly = p.digest_frequency === 'weekly';
      const { startUnix, endUnix: dayEndUnix, dateLabel } = getDayBoundsUnix(new Date(now), tz);
      const windowEndUnix = isWeekly
        ? getDayBoundsUnix(new Date(now + 6 * 86400_000), tz).endUnix
        : dayEndUnix;

      const watchingIds = watchingByUser.get(userId) ?? new Set<number>();
      const todays = schedule
        .filter(
          (s) =>
            watchingIds.has(s.media.id) &&
            s.airingAt >= startUnix &&
            s.airingAt < windowEndUnix,
        )
        .sort((a, b) => a.airingAt - b.airingAt);

      if (todays.length === 0) {
        skipped += 1;
        continue;
      }

      const timeFmt = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        ...(isWeekly ? { weekday: 'short' } : {}),
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
      const lines = todays.map((item) => {
        const localTime = timeFmt.format(new Date(item.airingAt * 1000));
        const url = `${appUrl}/anime/${item.media.id}`;
        return `• <a href="${escapeTelegramHtml(url)}">${escapeTelegramHtml(item.media.title)}</a> — Ep ${item.episode} (${escapeTelegramHtml(localTime)})`;
      });

      const freqLabel = isWeekly ? 'Weekly' : 'Daily';
      const htmlMessage = [
        `<b>🗞️ Animyx ${freqLabel} Digest (${escapeTelegramHtml(dateLabel)} · ${escapeTelegramHtml(tz)})</b>`,
        '',
        ...lines,
      ].join('\n');

      const nowIso = new Date(now).toISOString();
      const digestDedupeKey = `digest-${dateLabel}`;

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
            title: `${freqLabel} Digest`,
            message: `${freqLabel} Digest for ${dateLabel}`,
            dedupe_key: digestDedupeKey,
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
          .update({ last_digest_sent_at: nowIso })
          .eq('id', userId);
        deferred += 1;
        continue;
      }

      // Atomic dedupe claim prevents duplicate digests on concurrent cron runs
      const { data: claimedRow, error: claimErr } = await admin
        .from('alerts')
        .insert({
          user_id: userId,
          type: 'release_day',
          anilist_id: 0,
          title: `${freqLabel} Digest`,
          message: `${freqLabel} Digest for ${dateLabel}`,
          dedupe_key: digestDedupeKey,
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
            .update({ last_digest_sent_at: nowIso })
            .eq('id', userId),
        ]);
      } else {
        failed += 1;
        await admin
          .from('alerts')
          .update({
            status: 'failed',
            last_error: (res.error || 'Digest send failed').slice(0, 500),
          })
          .eq('id', claimedRow.id);
        void logNotificationError({
          admin,
          source: 'digest',
          job: 'digest',
          message: res.error || 'Digest send failed',
        });
      }
    } catch (err) {
      failed += 1;
      void logNotificationError({
        admin,
        source: 'digest',
        job: 'digest',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { checked: eligible.length, sent, deferred, skipped, failed };
}
