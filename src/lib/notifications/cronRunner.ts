import { createAdminClient } from '@/lib/supabase/admin';
import type { BotEnv } from '@/lib/auth/roles';
import {
  getAnimeByIds,
  getAnimeSequelRelationsByIds,
  WATCH_CHECK_REVALIDATE_SECONDS,
  type AnimeSequelRelations,
} from '@/lib/anilist/client';
import type { Anime } from '@/lib/anilist/types';
import { getDubStatusMapForCron, type DubStatus } from '@/lib/dubs/mydublist';
import { formatStartDateLabel, formatStartDateString } from '@/lib/utils';
import {
  escapeTelegramHtml,
  getAppBaseUrl,
  sendTelegramPhoto,
  type AlertType,
  type InlineKeyboardButton,
} from '@/lib/notifications/telegram';
import { computeInitialLastNotifiedEpisode } from '@/lib/notifications/watchState';
import { isInQuietHours, quietEndUtc } from '@/lib/notifications/quietHours';
import { logNotificationError } from '@/lib/notifications/errorLog';

export const BATCH_SIZE = 40;
export const DEFAULT_TIME_BUDGET_MS = 45_000;
export const DEFAULT_RECHECK_CAP = 40;
export const RECHECK_COOLDOWN_MS = 3 * 60 * 60 * 1000;
export const MAX_ALERT_ATTEMPTS = 3;
export const STALE_CLAIM_MS = 2 * 60 * 1000;

export function pickAlertImage(
  anime?: { banner?: string | null; image?: string | null } | null,
  fallbackUrl?: string | null,
): string | null {
  return anime?.image || fallbackUrl || anime?.banner || null;
}

export function buildAlertKeyboard(params: {
  appUrl: string;
  anilistId: number;
  type: AlertType;
  isFollowed?: boolean;
  libraryStatus?: string | null;
}): InlineKeyboardButton[][] {
  const { appUrl, anilistId, type, isFollowed, libraryStatus } = params;
  const openRow: InlineKeyboardButton[] = [
    { text: 'Open in Animyx', url: `${appUrl}/anime/${anilistId}` },
  ];
  const actions: InlineKeyboardButton[] = [];

  if (type === 'new_episode') {
    if (libraryStatus !== 'completed') {
      actions.push({ text: 'Complete', callback_data: `c:${anilistId}` });
    }
    actions.push({ text: 'Mute', callback_data: `m:${anilistId}` });
  } else if (type === 'finished_airing') {
    if (libraryStatus === 'watching') {
      actions.push({ text: 'Complete', callback_data: `c:${anilistId}` });
    }
  } else if (type === 'next_season') {
    if (
      libraryStatus !== 'plan_to_watch' &&
      libraryStatus !== 'watching' &&
      libraryStatus !== 'completed'
    ) {
      actions.push({ text: 'Plan to Watch', callback_data: `p:${anilistId}` });
    }
  } else if (type === 'release_day_before' || type === 'release_day') {
    if (libraryStatus !== 'watching' && libraryStatus !== 'completed') {
      actions.push({ text: 'Start Watching', callback_data: `s:${anilistId}` });
    }
    if (isFollowed) {
      actions.push({ text: 'Unfollow', callback_data: `u:${anilistId}` });
    }
  } else if (type === 'date_confirmed' || type === 'date_changed') {
    if (isFollowed) {
      actions.push({ text: 'Unfollow', callback_data: `u:${anilistId}` });
    }
  }

  return actions.length > 0 ? [openRow, actions] : [openRow];
}

export function hasPendingEpisode(state?: {
  next_episode?: number | null;
  last_notified_episode?: number | null;
} | null): boolean {
  return (
    typeof state?.next_episode === 'number' &&
    (state.last_notified_episode === null ||
      state.last_notified_episode === undefined ||
      state.last_notified_episode < state.next_episode)
  );
}

export function isFullDate(dateStr?: string | null): boolean {
  return Boolean(dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr));
}

export function addUtcDays(date: Date, days: number): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days));
  return d.toISOString().slice(0, 10);
}

export interface TelegramRecipient {
  chatId: string;
  botEnv: BotEnv;
  notifyNewEpisode: boolean;
  notifyFinalEpisode: boolean;
  notifySequel: boolean;
  notifyDub: boolean;
  timezone: string | null;
  quietStartHour: number | null;
  quietEndHour: number | null;
}

export type SendPhotoFn = typeof sendTelegramPhoto;

export interface CronDeps {
  admin?: ReturnType<typeof createAdminClient>;
  fetchAnimeByIds?: (ids: number[]) => Promise<Anime[]>;
  fetchSequelsByIds?: (ids: number[]) => Promise<AnimeSequelRelations[]>;
  fetchDubStatusMap?: (malIds: number[]) => Promise<Record<number, DubStatus> | null>;
  sendPhoto?: SendPhotoFn;
  nowMs?: () => number;
  timeBudgetMs?: number;
  recheckCap?: number;
  recheckCooldownMs?: number;
  staleClaimMs?: number;
  batchSize?: number;
  appUrl?: string;
}

interface AlertPayload {
  htmlCaption: string;
  inlineKeyboard?: InlineKeyboardButton[][];
}

export interface SendCardResult {
  sent: boolean;
  terminal: boolean;
  reason?:
    | 'already_sent'
    | 'expired'
    | 'max_attempts'
    | 'in_flight'
    | 'no_recipient'
    | 'opted_out'
    | 'quiet_deferred'
    | 'send_failed';
}

const SEQUEL_ALERT_TYPES = new Set<AlertType>([
  'new_release',
  'next_season',
  'release_day_before',
  'release_day',
  'date_confirmed',
  'date_changed',
]);
const DUB_ALERT_TYPES = new Set<AlertType>(['dub_started', 'dub_complete']);

export async function getActiveTelegramMap(
  admin: ReturnType<typeof createAdminClient>,
  botEnvFilter?: BotEnv,
) {
  let query = admin
    .from('telegram_links')
    .select('user_id, chat_id, bot_env')
    .eq('send_enabled', true)
    .not('chat_id', 'is', null);

  if (botEnvFilter) {
    query = query.eq('bot_env', botEnvFilter);
  }

  const { data } = await query;

  const userIds = (data ?? []).map((r) => r.user_id as string).filter(Boolean);
  const prefsByUser = new Map<
    string,
    {
      notifyNewEpisode: boolean;
      notifyFinalEpisode: boolean;
      notifySequel: boolean;
      notifyDub: boolean;
      timezone: string | null;
      quietStartHour: number | null;
      quietEndHour: number | null;
    }
  >();

  if (userIds.length > 0) {
    const { data: profiles } = await admin
      .from('profiles')
      .select(
        'id, notify_new_episode, notify_final_episode, notify_sequel, notify_dub, timezone, quiet_start_hour, quiet_end_hour',
      )
      .in('id', userIds);

    for (const p of profiles ?? []) {
      const notifyNewEpisode = p.notify_new_episode !== false;
      const notifyFinalEpisode =
        p.notify_final_episode === undefined || p.notify_final_episode === null
          ? notifyNewEpisode
          : p.notify_final_episode !== false;
      prefsByUser.set(p.id as string, {
        notifyNewEpisode,
        notifyFinalEpisode,
        notifySequel: p.notify_sequel !== false,
        notifyDub: p.notify_dub !== false,
        timezone: (p.timezone as string | null) ?? null,
        quietStartHour: (p.quiet_start_hour as number | null) ?? null,
        quietEndHour: (p.quiet_end_hour as number | null) ?? null,
      });
    }
  }

  const map = new Map<string, TelegramRecipient>();
  for (const row of data ?? []) {
    if (row.chat_id) {
      const uid = row.user_id as string;
      const prefs = prefsByUser.get(uid);
      const botEnv: BotEnv = row.bot_env === 'dev' ? 'dev' : 'prod';
      map.set(uid, {
        chatId: row.chat_id as string,
        botEnv,
        notifyNewEpisode: prefs?.notifyNewEpisode ?? true,
        notifyFinalEpisode: prefs?.notifyFinalEpisode ?? prefs?.notifyNewEpisode ?? true,
        notifySequel: prefs?.notifySequel ?? true,
        notifyDub: prefs?.notifyDub ?? true,
        timezone: prefs?.timezone ?? null,
        quietStartHour: prefs?.quietStartHour ?? null,
        quietEndHour: prefs?.quietEndHour ?? null,
      });
    }
  }
  return map;
}

export function isRecipientEligible(recipient: TelegramRecipient | undefined, type: AlertType): boolean {
  if (!recipient) return false;
  if (type === 'new_episode' && !recipient.notifyNewEpisode) return false;
  if (type === 'finished_airing' && !recipient.notifyFinalEpisode) return false;
  if (SEQUEL_ALERT_TYPES.has(type) && !recipient.notifySequel) return false;
  if (DUB_ALERT_TYPES.has(type) && !recipient.notifyDub) return false;
  return true;
}

export async function sendDedupedTelegramCard(params: {
  admin: ReturnType<typeof createAdminClient>;
  tgMap: Map<string, TelegramRecipient>;
  sendPhoto: SendPhotoFn;
  nowMs: () => number;
  staleClaimMs: number;
  userId: string;
  type: AlertType;
  anilistId: number;
  malId?: number | null;
  title: string;
  imageUrl?: string | null;
  dedupeKey: string;
  plainMessage: string;
  htmlCaption: string;
  inlineKeyboard?: InlineKeyboardButton[][];
  expiresAt?: string | null;
  legacyDedupeKeys?: string[];
}): Promise<SendCardResult> {
  const recipient = params.tgMap.get(params.userId);
  if (!recipient) return { sent: false, terminal: true, reason: 'no_recipient' };
  if (!isRecipientEligible(recipient, params.type)) {
    return { sent: false, terminal: true, reason: 'opted_out' };
  }

  const now = params.nowMs();
  if (params.expiresAt && now >= Date.parse(params.expiresAt)) {
    return { sent: false, terminal: true, reason: 'expired' };
  }

  if (params.legacyDedupeKeys && params.legacyDedupeKeys.length > 0) {
    const { data: legacyExisting } = await params.admin
      .from('alerts')
      .select('id')
      .eq('user_id', params.userId)
      .eq('type', params.type)
      .eq('anilist_id', params.anilistId)
      .in('dedupe_key', params.legacyDedupeKeys)
      .limit(1)
      .maybeSingle();
    if (legacyExisting) {
      return { sent: false, terminal: true, reason: 'already_sent' };
    }
  }

  const nowIso = new Date(now).toISOString();
  const payload: AlertPayload = {
    htmlCaption: params.htmlCaption,
    ...(params.inlineKeyboard ? { inlineKeyboard: params.inlineKeyboard } : {}),
  };

  if (
    isInQuietHours(
      now,
      recipient.timezone,
      recipient.quietStartHour,
      recipient.quietEndHour,
    )
  ) {
    const deliverAfterIso = quietEndUtc(
      now,
      recipient.timezone,
      recipient.quietStartHour!,
      recipient.quietEndHour!,
    );
    let effectiveExpiresAt = params.expiresAt ?? null;
    if (effectiveExpiresAt && Date.parse(deliverAfterIso) >= Date.parse(effectiveExpiresAt)) {
      effectiveExpiresAt = new Date(Date.parse(deliverAfterIso) + 6 * 3600 * 1000).toISOString();
    }
    await params.admin
      .from('alerts')
      .insert({
        user_id: params.userId,
        type: params.type,
        anilist_id: params.anilistId,
        mal_id: params.malId ?? null,
        title: params.title,
        image_url: params.imageUrl ?? null,
        message: params.plainMessage,
        dedupe_key: params.dedupeKey,
        bot_env: recipient.botEnv,
        status: 'pending',
        attempts: 0,
        claimed_at: null,
        deliver_after: deliverAfterIso,
        expires_at: effectiveExpiresAt,
        payload,
      })
      .select('id')
      .maybeSingle();
    return { sent: false, terminal: true, reason: 'quiet_deferred' };
  }

  let alertId: number | null = null;

  const { data: inserted, error: insertErr } = await params.admin
    .from('alerts')
    .insert({
      user_id: params.userId,
      type: params.type,
      anilist_id: params.anilistId,
      mal_id: params.malId ?? null,
      title: params.title,
      image_url: params.imageUrl ?? null,
      message: params.plainMessage,
      dedupe_key: params.dedupeKey,
      bot_env: recipient.botEnv,
      status: 'pending',
      attempts: 1,
      claimed_at: nowIso,
      expires_at: params.expiresAt ?? null,
      payload,
    })
    .select('id')
    .single();

  if (!insertErr && inserted) {
    alertId = inserted.id as number;
  } else {
    const { data: existing } = await params.admin
      .from('alerts')
      .select('id, status, attempts, claimed_at, expires_at')
      .eq('user_id', params.userId)
      .eq('type', params.type)
      .eq('anilist_id', params.anilistId)
      .eq('dedupe_key', params.dedupeKey)
      .maybeSingle();

    if (!existing) {
      return { sent: false, terminal: false, reason: 'send_failed' };
    }

    const status = existing.status as string;
    const attempts = (existing.attempts as number) ?? 0;
    const existingExpiresAt = existing.expires_at as string | null;

    if (status === 'sent') return { sent: false, terminal: true, reason: 'already_sent' };
    if (status === 'expired') return { sent: false, terminal: true, reason: 'expired' };

    if (existingExpiresAt && now >= Date.parse(existingExpiresAt)) {
      await params.admin.from('alerts').update({ status: 'expired' }).eq('id', existing.id);
      return { sent: false, terminal: true, reason: 'expired' };
    }

    if (attempts >= MAX_ALERT_ATTEMPTS) {
      await params.admin
        .from('alerts')
        .update({ status: 'expired', last_error: 'Max retry attempts reached' })
        .eq('id', existing.id);
      return { sent: false, terminal: true, reason: 'max_attempts' };
    }

    if (status === 'pending') {
      const claimedMs = existing.claimed_at ? Date.parse(existing.claimed_at as string) : 0;
      if (now - claimedMs < params.staleClaimMs) {
        return { sent: false, terminal: false, reason: 'in_flight' };
      }
    }

    const { data: claimed } = await params.admin
      .from('alerts')
      .update({
        status: 'pending',
        attempts: attempts + 1,
        claimed_at: nowIso,
        last_error: null,
        payload,
      })
      .eq('id', existing.id)
      .eq('status', status)
      .eq('attempts', attempts)
      .select('id')
      .maybeSingle();

    if (!claimed) {
      return { sent: false, terminal: false, reason: 'in_flight' };
    }

    alertId = claimed.id as number;
  }

  let sendOk = false;
  let sendErr = 'Unknown error';
  try {
    const res = await params.sendPhoto({
      userId: params.userId,
      chatId: recipient.chatId,
      botEnv: recipient.botEnv,
      photoUrl: params.imageUrl,
      caption: params.htmlCaption,
      inlineKeyboard: params.inlineKeyboard,
    });
    sendOk = res.ok;
    if (!res.ok && res.error) sendErr = res.error;
  } catch (err) {
    sendOk = false;
    sendErr = err instanceof Error ? err.message : String(err);
  }

  if (sendOk) {
    await params.admin
      .from('alerts')
      .update({
        status: 'sent',
        sent_at: new Date(params.nowMs()).toISOString(),
        last_error: null,
      })
      .eq('id', alertId);
    return { sent: true, terminal: true };
  }

  await params.admin
    .from('alerts')
    .update({
      status: 'failed',
      last_error: sendErr.slice(0, 500),
    })
    .eq('id', alertId);
  return { sent: false, terminal: false, reason: 'send_failed' };
}

export async function retryPendingAlerts(params: {
  admin: ReturnType<typeof createAdminClient>;
  tgMap: Map<string, TelegramRecipient>;
  sendPhoto: SendPhotoFn;
  fetchAnimeByIds?: (ids: number[]) => Promise<Anime[]>;
  nowMs: () => number;
  staleClaimMs: number;
  deadlineMs: number;
}): Promise<{ retried: number; sent: number }> {
  const { admin, tgMap, sendPhoto, fetchAnimeByIds, nowMs, staleClaimMs, deadlineMs } = params;
  const nowStartIso = new Date(nowMs()).toISOString();
  const { data: rows } = await admin
    .from('alerts')
    .select('id, user_id, type, anilist_id, dedupe_key, title, image_url, message, status, attempts, claimed_at, deliver_after, expires_at, payload')
    .in('status', ['failed', 'pending'])
    .lt('attempts', MAX_ALERT_ATTEMPTS)
    .or(`deliver_after.is.null,deliver_after.lte.${nowStartIso}`)
    .order('deliver_after', { ascending: true, nullsFirst: true })
    .order('created_at', { ascending: true })
    .limit(50);

  const nextSeasonIds = Array.from(
    new Set(
      (rows ?? [])
        .filter((r) => r.type === 'next_season')
        .map((r) => r.anilist_id as number)
        .filter((id) => Number.isInteger(id) && id > 0),
    ),
  );
  let nextSeasonStatusMap: Map<number, Anime> | null = null;
  if (nextSeasonIds.length > 0 && fetchAnimeByIds) {
    try {
      const list = await fetchAnimeByIds(nextSeasonIds);
      nextSeasonStatusMap = new Map(list.map((a) => [a.id, a]));
    } catch {
      nextSeasonStatusMap = null;
    }
  }

  let retried = 0;
  let sent = 0;

  for (const row of rows ?? []) {
    if (nowMs() >= deadlineMs) break;

    const now = nowMs();
    const status = row.status as string;
    const attempts = (row.attempts as number) ?? 0;
    const deliverAfter = (row.deliver_after as string | null) ?? null;
    const expiresAt = row.expires_at as string | null;

    if (deliverAfter && now < Date.parse(deliverAfter)) {
      continue;
    }

    if (status === 'pending' && attempts > 0) {
      const claimedMs = row.claimed_at ? Date.parse(row.claimed_at as string) : 0;
      if (now - claimedMs < staleClaimMs) {
        continue;
      }
    }

    if (expiresAt && now >= Date.parse(expiresAt)) {
      await admin.from('alerts').update({ status: 'expired' }).eq('id', row.id);
      continue;
    }

    const userId = row.user_id as string;
    const type = row.type as AlertType;

    if (type === 'next_season' && fetchAnimeByIds) {
      if (!nextSeasonStatusMap) {
        // Don't retry next_season without verifying it's still NOT_YET_RELEASED
        continue;
      }
      const seqInfo = nextSeasonStatusMap.get(row.anilist_id as number);
      if (seqInfo && seqInfo.rawStatus !== 'NOT_YET_RELEASED') {
        await admin
          .from('alerts')
          .update({ status: 'expired', last_error: 'Sequel is already released' })
          .eq('id', row.id);
        continue;
      }
    }

    const recipient = tgMap.get(userId);
    const isDeferredDigest =
      row.anilist_id === 0 &&
      typeof row.dedupe_key === 'string' &&
      row.dedupe_key.startsWith('digest-');

    if (isDeferredDigest ? !recipient : !isRecipientEligible(recipient, type)) {
      await admin
        .from('alerts')
        .update({ status: 'expired', last_error: 'Recipient ineligible or disconnected' })
        .eq('id', row.id);
      continue;
    }

    const { data: claimed } = await admin
      .from('alerts')
      .update({
        status: 'pending',
        attempts: attempts + 1,
        claimed_at: new Date(now).toISOString(),
        last_error: null,
      })
      .eq('id', row.id)
      .eq('status', status)
      .eq('attempts', attempts)
      .select('id')
      .maybeSingle();

    if (!claimed) continue;

    retried += 1;
    const payload = row.payload as AlertPayload | null;
    const htmlCaption = payload?.htmlCaption ?? escapeTelegramHtml(row.message as string);

    let sendOk = false;
    let sendErr = 'Unknown error';
    try {
      const res = await sendPhoto({
        userId,
        chatId: recipient!.chatId,
        botEnv: recipient!.botEnv,
        photoUrl: row.image_url as string | null,
        caption: htmlCaption,
        inlineKeyboard: payload?.inlineKeyboard,
      });
      sendOk = res.ok;
      if (!res.ok && res.error) sendErr = res.error;
    } catch (err) {
      sendOk = false;
      sendErr = err instanceof Error ? err.message : String(err);
    }

    if (sendOk) {
      sent += 1;
      await admin
        .from('alerts')
        .update({
          status: 'sent',
          sent_at: new Date(nowMs()).toISOString(),
          last_error: null,
        })
        .eq('id', row.id);
    } else {
      await admin
        .from('alerts')
        .update({
          status: 'failed',
          last_error: sendErr.slice(0, 500),
        })
        .eq('id', row.id);
    }
  }

  return { retried, sent };
}

async function sendFinishedAiringForAnime(params: {
  admin: ReturnType<typeof createAdminClient>;
  tgMap: Map<string, TelegramRecipient>;
  sendPhoto: SendPhotoFn;
  nowMs: () => number;
  staleClaimMs: number;
  appUrl: string;
  anime: Anime;
}): Promise<{ sent: number; allTerminal: boolean }> {
  const { admin, tgMap, sendPhoto, nowMs, staleClaimMs, appUrl, anime } = params;
  const { data: entries } = await admin
    .from('library_entries')
    .select('user_id, status, notify_episodes')
    .eq('anilist_id', anime.id)
    .in('status', ['watching', 'plan_to_watch']);

  if (!entries || entries.length === 0) return { sent: 0, allTerminal: true };

  let sent = 0;
  let allTerminal = true;
  const safeTitle = escapeTelegramHtml(anime.title);
  const totalLabel = anime.episodes ? `${anime.episodes} episodes` : 'All episodes';
  const imageUrl = pickAlertImage(anime);

  for (const entry of entries) {
    const userId = entry.user_id as string;
    const dedupeKey = `finished:${anime.id}:${userId}`;

    if (entry.status === 'watching' && entry.notify_episodes) {
      const res = await sendDedupedTelegramCard({
        admin,
        tgMap,
        sendPhoto,
        nowMs,
        staleClaimMs,
        userId,
        type: 'finished_airing',
        anilistId: anime.id,
        malId: anime.malId,
        title: anime.title,
        imageUrl,
        dedupeKey,
        plainMessage: `${anime.title} has finished airing.`,
        htmlCaption: `<b>🏁 Finished Airing</b>\n<b>${safeTitle}</b>\n${escapeTelegramHtml(totalLabel)} have aired.`,
        inlineKeyboard: buildAlertKeyboard({
          appUrl,
          anilistId: anime.id,
          type: 'finished_airing',
          libraryStatus: entry.status as string,
        }),
      });
      if (res.sent) sent += 1;
      if (!res.terminal) allTerminal = false;
    } else if (entry.status === 'plan_to_watch') {
      const res = await sendDedupedTelegramCard({
        admin,
        tgMap,
        sendPhoto,
        nowMs,
        staleClaimMs,
        userId,
        type: 'finished_airing',
        anilistId: anime.id,
        malId: anime.malId,
        title: anime.title,
        imageUrl,
        dedupeKey,
        plainMessage: `${anime.title} has finished airing.`,
        htmlCaption: `<b>🏁 Finished Airing</b>\n<b>${safeTitle}</b>\n${escapeTelegramHtml(totalLabel)}`,
        inlineKeyboard: buildAlertKeyboard({
          appUrl,
          anilistId: anime.id,
          type: 'finished_airing',
          libraryStatus: entry.status as string,
        }),
      });
      if (res.sent) sent += 1;
      if (!res.terminal) allTerminal = false;
    }
  }

  return { sent, allTerminal };
}

function computeHighestAiredEpisode(
  animeInfo: Anime | undefined,
  row: { next_episode?: number | null; next_airing_at?: number | null },
  nowSec: number,
): number | null {
  if (animeInfo) {
    if (
      animeInfo.rawStatus === 'FINISHED' &&
      typeof animeInfo.episodes === 'number' &&
      animeInfo.episodes > 0
    ) {
      return animeInfo.episodes;
    }
    if (typeof animeInfo.nextEpisode?.episode === 'number') {
      if (animeInfo.nextEpisode.airingAt <= nowSec) {
        return animeInfo.nextEpisode.episode;
      }
      return animeInfo.nextEpisode.episode > 1 ? animeInfo.nextEpisode.episode - 1 : null;
    }
  }
  if (
    typeof row.next_episode === 'number' &&
    typeof row.next_airing_at === 'number' &&
    row.next_airing_at <= nowSec
  ) {
    return row.next_episode;
  }
  return null;
}

function computeBaselineEpisode(
  animeInfo: Anime | undefined,
  row: { next_episode?: number | null; next_airing_at?: number | null },
  nowSec: number,
): number | null {
  if (animeInfo) {
    return computeInitialLastNotifiedEpisode(animeInfo, nowSec);
  }
  if (typeof row.next_episode === 'number') {
    if (typeof row.next_airing_at === 'number' && row.next_airing_at <= nowSec) {
      return row.next_episode;
    }
    return Math.max(0, row.next_episode - 1);
  }
  return null;
}

interface WatchStateBatchRow {
  anilist_id: number;
  next_airing_at: number | null;
  next_episode: number | null;
  last_notified_episode: number | null;
  episodes_total: number | null;
  last_status: string | null;
}

async function processAnimeEpisodeBatch(params: {
  admin: ReturnType<typeof createAdminClient>;
  tgMap: Map<string, TelegramRecipient>;
  sendPhoto: SendPhotoFn;
  fetchAnimeByIds: (ids: number[]) => Promise<Anime[]>;
  nowMs: () => number;
  deadlineMs: number;
  staleClaimMs: number;
  appUrl: string;
  rows: WatchStateBatchRow[];
  jobLabel: string;
}): Promise<{ sent: number }> {
  const {
    admin,
    tgMap,
    sendPhoto,
    fetchAnimeByIds,
    nowMs,
    deadlineMs,
    staleClaimMs,
    appUrl,
    rows,
  } = params;

  if (rows.length === 0) return { sent: 0 };

  const batchIds = rows.map((d) => d.anilist_id);
  let refreshed: Anime[] = [];
  try {
    refreshed = await fetchAnimeByIds(batchIds);
    if (refreshed.length === 0 && batchIds.length > 0) {
      console.warn('[cron] runEpisodesJob AniList returned empty response for batch:', batchIds.length);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('[cron] runEpisodesJob AniList fetch failed:', msg);
    void logNotificationError({
      admin,
      source: 'cronRunner',
      job: params.jobLabel,
      message: `AniList fetch failed: ${msg}`,
    });
    refreshed = [];
  }
  const refreshedMap = new Map(refreshed.map((a) => [a.id, a]));

  const { data: watchers } = await admin
    .from('library_entries')
    .select('user_id, anilist_id, mal_id, title, image_url, episodes_total, status')
    .in('anilist_id', batchIds)
    .eq('status', 'watching')
    .eq('notify_episodes', true);

  const watchersByAnime = new Map<number, typeof watchers>();
  for (const w of watchers ?? []) {
    const list = watchersByAnime.get(w.anilist_id as number) ?? [];
    list.push(w);
    watchersByAnime.set(w.anilist_id as number, list);
  }

  let sent = 0;
  const nowSec = Math.floor(nowMs() / 1000);
  const terminalEpisodeAnimeIds = new Set<number>();
  const baselinedAnimeIds = new Set<number>();

  for (const row of rows) {
    if (nowMs() >= deadlineMs) break;
    const anilistId = row.anilist_id;
    const animeInfo = refreshedMap.get(anilistId);

    const highestAiredEp = computeHighestAiredEpisode(animeInfo, row, nowSec);

    // If last_notified_episode is null (no baseline):
    // - If Episode 1 is due/aired now (highestAiredEp === 1), notify Episode 1 normally (no backlog).
    // - Otherwise, set a silent baseline and do not backfill old episodes.
    if (row.last_notified_episode === null || row.last_notified_episode === undefined) {
      if (highestAiredEp !== 1) {
        const baseline = computeBaselineEpisode(animeInfo, row, nowSec);
        baselinedAnimeIds.add(anilistId);
        await admin
          .from('anime_watch_state')
          .update({
            last_notified_episode: baseline,
            last_checked_at: new Date(nowMs()).toISOString(),
          })
          .eq('anilist_id', anilistId);
        continue;
      }
    }

    const effectiveLastNotified =
      typeof row.last_notified_episode === 'number' ? row.last_notified_episode : 0;
    if (highestAiredEp === null || highestAiredEp <= effectiveLastNotified) {
      // Nothing new aired; allow state refresh (next_airing_at / next_episode / last_status) below.
      terminalEpisodeAnimeIds.add(anilistId);
      continue;
    }

    const fromEp = effectiveLastNotified + 1;
    const toEp = highestAiredEp;
    const total = row.episodes_total;
    const animeWatchers = watchersByAnime.get(anilistId) ?? [];
    const rangeKeys: string[] = [];
    for (let epNum = fromEp; epNum <= toEp; epNum += 1) {
      rangeKeys.push(`ep-${epNum}`);
    }

    let allTerminal = true;
    for (const w of animeWatchers) {
      const userId = w.user_id as string;
      const title = (w.title as string) || animeInfo?.title || `Anime #${anilistId}`;
      const epTotal = (w.episodes_total as number | null) ?? total ?? animeInfo?.episodes ?? null;
      const safeTitle = escapeTelegramHtml(title);
      const imageUrl = pickAlertImage(animeInfo, w.image_url as string | null);
      const malId = (w.mal_id as number | null) ?? animeInfo?.malId ?? null;
      const isFinalEpisode =
        (typeof epTotal === 'number' && epTotal > 0 && toEp >= epTotal) ||
        animeInfo?.rawStatus === 'FINISHED';

      let unsentEps: number[] = [];
      if (toEp === fromEp) {
        unsentEps = [toEp];
      } else {
        const { data: existingAlerts } = await admin
          .from('alerts')
          .select('dedupe_key')
          .eq('user_id', userId)
          .eq('type', 'new_episode')
          .eq('anilist_id', anilistId)
          .in('dedupe_key', rangeKeys);
        const existingSet = new Set((existingAlerts ?? []).map((a) => a.dedupe_key as string));
        for (let epNum = fromEp; epNum <= toEp; epNum += 1) {
          if (!existingSet.has(`ep-${epNum}`)) {
            unsentEps.push(epNum);
          }
        }
      }

      if (unsentEps.length === 0) {
        continue;
      }

      const recipient = tgMap.get(userId);
      const recordFinishedKeyForUser = async () => {
        if (!isFinalEpisode) return;
        const finKey = `finished:${anilistId}:${userId}`;
        const { data: existingFin } = await admin
          .from('alerts')
          .select('id')
          .eq('user_id', userId)
          .eq('type', 'finished_airing')
          .eq('anilist_id', anilistId)
          .eq('dedupe_key', finKey)
          .maybeSingle();
        if (!existingFin) {
          const nowIso = new Date(nowMs()).toISOString();
          await admin.from('alerts').insert({
            user_id: userId,
            type: 'finished_airing',
            anilist_id: anilistId,
            mal_id: malId,
            title,
            image_url: imageUrl,
            message: `${title} has finished airing.`,
            dedupe_key: finKey,
            bot_env: recipient?.botEnv ?? 'prod',
            status: 'sent',
            attempts: 1,
            claimed_at: nowIso,
            sent_at: nowIso,
          });
        }
      };

      if (unsentEps.length === 1) {
        const ep = unsentEps[0];
        const epLabel = epTotal ? `Episode ${ep} / ${epTotal}` : `Episode ${ep}`;
        const useFinalFormat = isFinalEpisode && recipient?.notifyFinalEpisode !== false;
        const plainMessage = useFinalFormat
          ? `${title} — ${epLabel} (Final Episode) has aired!`
          : `${title} — ${epLabel} has aired!`;
        const htmlCaption = useFinalFormat
          ? `<b>🏁 Final Episode Aired</b>\n<b>${safeTitle}</b>\n${escapeTelegramHtml(epLabel)} has aired.`
          : `<b>📺 New Episode</b>\n<b>${safeTitle}</b>\n${escapeTelegramHtml(epLabel)} has aired!`;

        let res = await sendDedupedTelegramCard({
          admin,
          tgMap,
          sendPhoto,
          nowMs,
          staleClaimMs,
          userId,
          type: 'new_episode',
          anilistId,
          malId,
          title,
          imageUrl,
          dedupeKey: `ep-${ep}`,
          plainMessage,
          htmlCaption,
          inlineKeyboard: buildAlertKeyboard({
            appUrl,
            anilistId,
            type: useFinalFormat ? 'finished_airing' : 'new_episode',
            libraryStatus: w.status as string,
          }),
        });
        if (res.reason === 'opted_out' && isFinalEpisode && recipient?.notifyFinalEpisode) {
          res = await sendDedupedTelegramCard({
            admin,
            tgMap,
            sendPhoto,
            nowMs,
            staleClaimMs,
            userId,
            type: 'finished_airing',
            anilistId,
            malId,
            title,
            imageUrl,
            dedupeKey: `finished:${anilistId}:${userId}`,
            plainMessage: `${title} — ${epLabel} (Final Episode) has aired!`,
            htmlCaption: `<b>🏁 Final Episode Aired</b>\n<b>${safeTitle}</b>\n${escapeTelegramHtml(epLabel)} has aired.`,
            inlineKeyboard: buildAlertKeyboard({
              appUrl,
              anilistId,
              type: 'finished_airing',
              libraryStatus: w.status as string,
            }),
          });
        }
        if (res.sent) sent += 1;
        if (!res.terminal) allTerminal = false;
        if (res.sent || res.reason === 'quiet_deferred' || res.reason === 'opted_out') {
          await recordFinishedKeyForUser();
        }
      } else {
        const firstEp = unsentEps[0];
        const lastEp = unsentEps[unsentEps.length - 1];
        const rangeText = isFinalEpisode
          ? `Episodes ${firstEp}–${lastEp} (Final) have aired`
          : `Episodes ${firstEp}–${lastEp} have aired`;
        const res = await sendDedupedTelegramCard({
          admin,
          tgMap,
          sendPhoto,
          nowMs,
          staleClaimMs,
          userId,
          type: 'new_episode',
          anilistId,
          malId,
          title,
          imageUrl,
          dedupeKey: `ep-${lastEp}`,
          plainMessage: `${title} — ${rangeText}`,
          htmlCaption: isFinalEpisode
            ? `<b>🏁 Final Episodes Aired</b>\n<b>${safeTitle}</b>\n${escapeTelegramHtml(rangeText)}`
            : `<b>📺 New Episodes</b>\n<b>${safeTitle}</b>\n${escapeTelegramHtml(rangeText)}`,
          inlineKeyboard: buildAlertKeyboard({
            appUrl,
            anilistId,
            type: isFinalEpisode ? 'finished_airing' : 'new_episode',
            libraryStatus: w.status as string,
          }),
        });
        if (res.sent) sent += 1;
        if (!res.terminal) allTerminal = false;

        if (res.sent || res.reason === 'quiet_deferred') {
          const nowIso = new Date(nowMs()).toISOString();
          const extraRows = unsentEps
            .filter((epNum) => epNum !== lastEp)
            .map((epNum) => ({
              user_id: userId,
              type: 'new_episode',
              anilist_id: anilistId,
              mal_id: malId,
              title,
              image_url: imageUrl,
              message: `${title} — ${rangeText}`,
              dedupe_key: `ep-${epNum}`,
              bot_env: recipient?.botEnv ?? 'prod',
              status: 'sent',
              attempts: 1,
              claimed_at: nowIso,
              sent_at: nowIso,
            }));
          if (extraRows.length > 0) {
            await admin.from('alerts').insert(extraRows);
          }
          await recordFinishedKeyForUser();
        }
      }
    }

    if (allTerminal) {
      terminalEpisodeAnimeIds.add(anilistId);
      await admin
        .from('anime_watch_state')
        .update({ last_notified_episode: toEp, last_checked_at: new Date(nowMs()).toISOString() })
        .eq('anilist_id', anilistId);
    }
  }

  if (nowMs() >= deadlineMs) return { sent };

  for (const anime of refreshed) {
    let finishedAllTerminal = true;
    if (anime.rawStatus === 'FINISHED' && !baselinedAnimeIds.has(anime.id)) {
      const finRes = await sendFinishedAiringForAnime({
        admin,
        tgMap,
        sendPhoto,
        nowMs,
        staleClaimMs,
        appUrl,
        anime,
      });
      sent += finRes.sent;
      finishedAllTerminal = finRes.allTerminal;
    }

    const canAdvanceEpisode =
      terminalEpisodeAnimeIds.has(anime.id) || baselinedAnimeIds.has(anime.id);
    await admin
      .from('anime_watch_state')
      .update({
        ...(anime.rawStatus === 'FINISHED' && !finishedAllTerminal
          ? {}
          : { last_status: anime.rawStatus ?? null }),
        ...(canAdvanceEpisode
          ? {
              next_airing_at: anime.nextEpisode?.airingAt ?? null,
              next_episode: anime.nextEpisode?.episode ?? null,
            }
          : {}),
        episodes_total: anime.episodes ?? null,
        last_checked_at: new Date(nowMs()).toISOString(),
      })
      .eq('anilist_id', anime.id);
  }

  return { sent };
}

export async function runEpisodesJob(
  admin: ReturnType<typeof createAdminClient>,
  tgMap: Map<string, TelegramRecipient>,
  deps: CronDeps = {},
) {
  const nowMs = deps.nowMs ?? (() => Date.now());
  const sendPhoto = deps.sendPhoto ?? sendTelegramPhoto;
  const fetchAnimeByIds =
    deps.fetchAnimeByIds ?? ((ids: number[]) => getAnimeByIds(ids, WATCH_CHECK_REVALIDATE_SECONDS));
  const staleClaimMs = deps.staleClaimMs ?? STALE_CLAIM_MS;
  const batchSize = deps.batchSize ?? BATCH_SIZE;
  const timeBudgetMs = deps.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS;
  const recheckCap = deps.recheckCap ?? DEFAULT_RECHECK_CAP;
  const recheckCooldownMs = deps.recheckCooldownMs ?? RECHECK_COOLDOWN_MS;
  const deadlineMs = nowMs() + timeBudgetMs;
  const appUrl = deps.appUrl ?? getAppBaseUrl();

  let sent = 0;
  let dueChecked = 0;
  let rechecked = 0;

  // 0. Retry previously failed or crashed-after-claim alerts first
  const retryRes = await retryPendingAlerts({
    admin,
    tgMap,
    sendPhoto,
    fetchAnimeByIds,
    nowMs,
    staleClaimMs,
    deadlineMs,
  });
  sent += retryRes.sent;

  // 1. DB-first: check due episodes in batches within the time budget
  const seenAnimeIds = new Set<number>();
  while (nowMs() < deadlineMs) {
    const nowSec = Math.floor(nowMs() / 1000);
    const { data: dueRows } = await admin
      .from('anime_watch_state')
      .select('anilist_id, next_airing_at, next_episode, last_notified_episode, episodes_total, last_status')
      .lte('next_airing_at', nowSec)
      .not('next_episode', 'is', null)
      .order('next_airing_at', { ascending: true })
      .limit(batchSize);

    const due = (dueRows ?? []).filter(
      (r) =>
        typeof r.next_episode === 'number' &&
        !seenAnimeIds.has(r.anilist_id as number) &&
        (r.last_notified_episode === null || r.last_notified_episode < r.next_episode),
    ) as WatchStateBatchRow[];

    if (due.length === 0) break;

    for (const r of due) {
      seenAnimeIds.add(r.anilist_id);
    }
    dueChecked += due.length;

    const batchRes = await processAnimeEpisodeBatch({
      admin,
      tgMap,
      sendPhoto,
      fetchAnimeByIds,
      nowMs,
      deadlineMs,
      staleClaimMs,
      appUrl,
      rows: due,
      jobLabel: 'episodes',
    });
    sent += batchRes.sent;

    if (due.length < batchSize) break;
  }

  // 2. DB-first: check release_follows AND user_sequel_watches for 1-day-before and release-day
  if (nowMs() < deadlineMs) {
    const now = new Date(nowMs());
    const todayStr = addUtcDays(now, 0);
    const tomorrowStr = addUtcDays(now, 1);

    const [
      { data: dayBeforeRows },
      { data: releaseDayRows },
      { data: seqDayBeforeRows },
      { data: seqReleaseDayRows },
    ] = await Promise.all([
      admin
        .from('release_follows')
        .select('id, user_id, anilist_id, mal_id, title, image_url, start_date')
        .eq('start_date', tomorrowStr)
        .eq('sent_day_before', false),
      admin
        .from('release_follows')
        .select('id, user_id, anilist_id, mal_id, title, image_url, start_date')
        .eq('start_date', todayStr)
        .eq('sent_release_day', false),
      admin
        .from('user_sequel_watches')
        .select('id, user_id, source_anilist_id, sequel_anilist_id, mal_id, title, image_url, start_date')
        .eq('start_date', tomorrowStr)
        .eq('sent_day_before', false),
      admin
        .from('user_sequel_watches')
        .select('id, user_id, source_anilist_id, sequel_anilist_id, mal_id, title, image_url, start_date')
        .eq('start_date', todayStr)
        .eq('sent_release_day', false),
    ]);

    const step2Ids = Array.from(
      new Set([
        ...(dayBeforeRows ?? []).map((r) => r.anilist_id as number),
        ...(releaseDayRows ?? []).map((r) => r.anilist_id as number),
        ...(seqDayBeforeRows ?? []).map((r) => r.sequel_anilist_id as number),
        ...(seqReleaseDayRows ?? []).map((r) => r.sequel_anilist_id as number),
      ]),
    );
    const step2AnimeMap = new Map<number, Anime>();
    if (step2Ids.length > 0) {
      try {
        const list = await fetchAnimeByIds(step2Ids);
        for (const a of list) step2AnimeMap.set(a.id, a);
      } catch {
        // Fallback to stored image_url if AniList is unavailable
      }
    }

    const libStatusMap = new Map<string, string>();
    if (step2Ids.length > 0) {
      const { data: libExisting } = await admin
        .from('library_entries')
        .select('user_id, anilist_id, status')
        .in('anilist_id', step2Ids);
      for (const le of libExisting ?? []) {
        libStatusMap.set(`${le.user_id}:${le.anilist_id}`, le.status as string);
      }
    }

    const skipSeqLibSet = new Set<string>();
    for (const [key, st] of libStatusMap.entries()) {
      if (st === 'watching' || st === 'completed') {
        skipSeqLibSet.add(key);
      }
    }

    const seqSourceIds = Array.from(
      new Set([
        ...(seqDayBeforeRows ?? []).map((r) => r.source_anilist_id as number),
        ...(seqReleaseDayRows ?? []).map((r) => r.source_anilist_id as number),
      ]),
    ).filter((id) => Number.isInteger(id) && id > 0);
    const activeSeqSourceSet = new Set<string>();
    if (seqSourceIds.length > 0) {
      const { data: activeSources } = await admin
        .from('library_entries')
        .select('user_id, anilist_id')
        .in('anilist_id', seqSourceIds)
        .in('status', ['watching', 'completed']);
      for (const s of activeSources ?? []) {
        activeSeqSourceSet.add(`${s.user_id}:${s.anilist_id}`);
      }
    }

    for (const row of dayBeforeRows ?? []) {
      if (nowMs() >= deadlineMs) break;
      const anilistId = row.anilist_id as number;
      const userId = row.user_id as string;
      const animeInfo = step2AnimeMap.get(anilistId);
      const title = (row.title as string) || animeInfo?.title || `Anime #${anilistId}`;
      const res = await sendDedupedTelegramCard({
        admin,
        tgMap,
        sendPhoto,
        nowMs,
        staleClaimMs,
        userId,
        type: 'release_day_before',
        anilistId,
        malId: (row.mal_id as number | null) ?? animeInfo?.malId ?? null,
        title,
        imageUrl: pickAlertImage(animeInfo, row.image_url as string | null),
        dedupeKey: `day-before-${tomorrowStr}`,
        plainMessage: `${title} premieres tomorrow (${tomorrowStr}).`,
        htmlCaption: `<b>⏳ Premieres Tomorrow</b>\n<b>${escapeTelegramHtml(title)}</b>\nStarts airing ${escapeTelegramHtml(formatStartDateLabel(tomorrowStr))}.`,
        expiresAt: `${tomorrowStr}T00:00:00.000Z`,
        inlineKeyboard: buildAlertKeyboard({
          appUrl,
          anilistId,
          type: 'release_day_before',
          isFollowed: true,
          libraryStatus: libStatusMap.get(`${userId}:${anilistId}`) ?? null,
        }),
      });
      if (res.sent) sent += 1;
      if (res.terminal) {
        await admin.from('release_follows').update({ sent_day_before: true }).eq('id', row.id);
      }
    }

    for (const row of seqDayBeforeRows ?? []) {
      if (nowMs() >= deadlineMs) break;
      const anilistId = row.sequel_anilist_id as number;
      const userId = row.user_id as string;
      const sourceId = row.source_anilist_id as number;
      if (
        skipSeqLibSet.has(`${userId}:${anilistId}`) ||
        !activeSeqSourceSet.has(`${userId}:${sourceId}`)
      ) {
        await admin.from('user_sequel_watches').update({ sent_day_before: true }).eq('id', row.id);
        continue;
      }
      const animeInfo = step2AnimeMap.get(anilistId);
      const title = (row.title as string) || animeInfo?.title || `Anime #${anilistId}`;
      const res = await sendDedupedTelegramCard({
        admin,
        tgMap,
        sendPhoto,
        nowMs,
        staleClaimMs,
        userId,
        type: 'release_day_before',
        anilistId,
        malId: (row.mal_id as number | null) ?? animeInfo?.malId ?? null,
        title,
        imageUrl: pickAlertImage(animeInfo, row.image_url as string | null),
        dedupeKey: `day-before-${tomorrowStr}`,
        plainMessage: `${title} premieres tomorrow (${tomorrowStr}).`,
        htmlCaption: `<b>⏳ Premieres Tomorrow</b>\n<b>${escapeTelegramHtml(title)}</b>\nStarts airing ${escapeTelegramHtml(formatStartDateLabel(tomorrowStr))}.`,
        expiresAt: `${tomorrowStr}T00:00:00.000Z`,
        inlineKeyboard: buildAlertKeyboard({
          appUrl,
          anilistId,
          type: 'release_day_before',
          isFollowed: false,
          libraryStatus: libStatusMap.get(`${userId}:${anilistId}`) ?? null,
        }),
      });
      if (res.sent) sent += 1;
      if (res.terminal) {
        await admin.from('user_sequel_watches').update({ sent_day_before: true }).eq('id', row.id);
      }
    }

    for (const row of releaseDayRows ?? []) {
      if (nowMs() >= deadlineMs) break;
      const anilistId = row.anilist_id as number;
      const userId = row.user_id as string;
      const animeInfo = step2AnimeMap.get(anilistId);
      const title = (row.title as string) || animeInfo?.title || `Anime #${anilistId}`;
      const res = await sendDedupedTelegramCard({
        admin,
        tgMap,
        sendPhoto,
        nowMs,
        staleClaimMs,
        userId,
        type: 'release_day',
        anilistId,
        malId: (row.mal_id as number | null) ?? animeInfo?.malId ?? null,
        title,
        imageUrl: pickAlertImage(animeInfo, row.image_url as string | null),
        dedupeKey: `released-${anilistId}`,
        legacyDedupeKeys: [`release-day-${todayStr}`],
        plainMessage: `${title} premieres today!`,
        htmlCaption: `<b>🎉 Premiering Today</b>\n<b>${escapeTelegramHtml(title)}</b>\nStarts airing today!`,
        expiresAt: `${tomorrowStr}T00:00:00.000Z`,
        inlineKeyboard: buildAlertKeyboard({
          appUrl,
          anilistId,
          type: 'release_day',
          isFollowed: true,
          libraryStatus: libStatusMap.get(`${userId}:${anilistId}`) ?? null,
        }),
      });
      if (res.sent) sent += 1;
      if (res.terminal) {
        await admin.from('release_follows').update({ sent_release_day: true }).eq('id', row.id);
      }
    }

    for (const row of seqReleaseDayRows ?? []) {
      if (nowMs() >= deadlineMs) break;
      const anilistId = row.sequel_anilist_id as number;
      const userId = row.user_id as string;
      const sourceId = row.source_anilist_id as number;
      if (
        skipSeqLibSet.has(`${userId}:${anilistId}`) ||
        !activeSeqSourceSet.has(`${userId}:${sourceId}`)
      ) {
        await admin.from('user_sequel_watches').update({ sent_release_day: true }).eq('id', row.id);
        continue;
      }
      const animeInfo = step2AnimeMap.get(anilistId);
      const title = (row.title as string) || animeInfo?.title || `Anime #${anilistId}`;
      const res = await sendDedupedTelegramCard({
        admin,
        tgMap,
        sendPhoto,
        nowMs,
        staleClaimMs,
        userId,
        type: 'release_day',
        anilistId,
        malId: (row.mal_id as number | null) ?? animeInfo?.malId ?? null,
        title,
        imageUrl: pickAlertImage(animeInfo, row.image_url as string | null),
        dedupeKey: `released-${anilistId}`,
        legacyDedupeKeys: [`release-day-${todayStr}`],
        plainMessage: `${title} premieres today!`,
        htmlCaption: `<b>🎉 Premiering Today</b>\n<b>${escapeTelegramHtml(title)}</b>\nStarts airing today!`,
        expiresAt: `${tomorrowStr}T00:00:00.000Z`,
        inlineKeyboard: buildAlertKeyboard({
          appUrl,
          anilistId,
          type: 'release_day',
          isFollowed: false,
          libraryStatus: libStatusMap.get(`${userId}:${anilistId}`) ?? null,
        }),
      });
      if (res.sent) sent += 1;
      if (res.terminal) {
        await admin.from('user_sequel_watches').update({ sent_release_day: true }).eq('id', row.id);
      }
    }
  }

  // 3. Recheck tracked RELEASING anime with missing or past/stuck next_airing_at (oldest-checked first, capped)
  if (nowMs() < deadlineMs && recheckCap > 0) {
    const { data: trackedWatchRows } = await admin
      .from('library_entries')
      .select('anilist_id')
      .eq('status', 'watching')
      .eq('notify_episodes', true);

    const trackedIds = Array.from(
      new Set((trackedWatchRows ?? []).map((r) => r.anilist_id as number)),
    ).filter((id) => !seenAnimeIds.has(id));

    if (trackedIds.length > 0) {
      const nowSec = Math.floor(nowMs() / 1000);
      const { data: watchStates } = await admin
        .from('anime_watch_state')
        .select(
          'anilist_id, next_airing_at, next_episode, last_notified_episode, episodes_total, last_status, last_checked_at',
        )
        .in('anilist_id', trackedIds);

      const candidates = (watchStates ?? [])
        .filter((r) => {
          const aid = r.anilist_id as number;
          if (seenAnimeIds.has(aid)) return false;
          const st = r.last_status as string | null;
          if (st !== 'RELEASING' && st !== null && st !== undefined) return false;
          const nextAt = r.next_airing_at as number | null | undefined;
          if (nextAt !== null && nextAt !== undefined && nextAt > nowSec) return false;
          const lastChecked = r.last_checked_at as string | null | undefined;
          if (lastChecked) {
            const lastMs = Date.parse(lastChecked);
            if (!Number.isNaN(lastMs) && nowMs() - lastMs < recheckCooldownMs) {
              return false;
            }
          }
          return true;
        })
        .sort((a, b) => {
          const sa = (a.last_checked_at as string | null) ?? '';
          const sb = (b.last_checked_at as string | null) ?? '';
          return sa.localeCompare(sb);
        })
        .slice(0, recheckCap) as WatchStateBatchRow[];

      for (let i = 0; i < candidates.length; i += batchSize) {
        if (nowMs() >= deadlineMs) break;
        const batch = candidates.slice(i, i + batchSize);
        for (const r of batch) seenAnimeIds.add(r.anilist_id);
        rechecked += batch.length;

        const batchRes = await processAnimeEpisodeBatch({
          admin,
          tgMap,
          sendPhoto,
          fetchAnimeByIds,
          nowMs,
          deadlineMs,
          staleClaimMs,
          appUrl,
          rows: batch,
          jobLabel: 'episodes',
        });
        sent += batchRes.sent;
      }
    }
  }

  return { dueChecked, rechecked, recheckCap, retried: retryRes.retried, sent };
}

export async function runDailyJob(
  admin: ReturnType<typeof createAdminClient>,
  tgMap: Map<string, TelegramRecipient>,
  deps: CronDeps = {},
) {
  const nowMs = deps.nowMs ?? (() => Date.now());
  const sendPhoto = deps.sendPhoto ?? sendTelegramPhoto;
  const fetchAnimeByIds =
    deps.fetchAnimeByIds ?? ((ids: number[]) => getAnimeByIds(ids, WATCH_CHECK_REVALIDATE_SECONDS));
  const staleClaimMs = deps.staleClaimMs ?? STALE_CLAIM_MS;
  const batchSize = deps.batchSize ?? BATCH_SIZE;
  const timeBudgetMs = deps.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS;
  const deadlineMs = nowMs() + timeBudgetMs;
  const appUrl = deps.appUrl ?? getAppBaseUrl();

  let sent = 0;
  let checked = 0;
  let skipped = 0;

  // 0. Retry previously failed or crashed-after-claim alerts first
  const retryRes = await retryPendingAlerts({
    admin,
    tgMap,
    sendPhoto,
    fetchAnimeByIds,
    nowMs,
    staleClaimMs,
    deadlineMs,
  });
  sent += retryRes.sent;

  const [
    { data: watchingRows },
    { data: planAiringRows },
    { data: followRows },
    { data: sequelWatchRows },
  ] = await Promise.all([
    admin
      .from('library_entries')
      .select('anilist_id')
      .eq('status', 'watching')
      .eq('notify_episodes', true),
    admin
      .from('library_entries')
      .select('anilist_id')
      .eq('status', 'plan_to_watch')
      .or('airing_status.ilike.%airing%,airing_status.ilike.%releasing%'),
    admin
      .from('release_follows')
      .select('id, user_id, anilist_id, mal_id, title, image_url, start_date, sent_release_day'),
    admin
      .from('user_sequel_watches')
      .select('id, user_id, source_anilist_id, sequel_anilist_id, mal_id, title, image_url, start_date, sent_release_day'),
  ]);

  const trackedLibraryIds = new Set<number>([
    ...(watchingRows ?? []).map((r) => r.anilist_id as number),
    ...(planAiringRows ?? []).map((r) => r.anilist_id as number),
  ]);

  const followsByAnime = new Map<number, NonNullable<typeof followRows>>();
  for (const f of followRows ?? []) {
    const list = followsByAnime.get(f.anilist_id as number) ?? [];
    list.push(f);
    followsByAnime.set(f.anilist_id as number, list);
  }

  const seqWatchesByAnime = new Map<number, NonNullable<typeof sequelWatchRows>>();
  for (const sw of sequelWatchRows ?? []) {
    const list = seqWatchesByAnime.get(sw.sequel_anilist_id as number) ?? [];
    list.push(sw);
    seqWatchesByAnime.set(sw.sequel_anilist_id as number, list);
  }

  const seqWatchIds = Array.from(seqWatchesByAnime.keys());
  const skipSeqLibSet = new Set<string>();
  if (seqWatchIds.length > 0) {
    const { data: libExisting } = await admin
      .from('library_entries')
      .select('user_id, anilist_id')
      .in('anilist_id', seqWatchIds)
      .in('status', ['watching', 'completed']);
    for (const le of libExisting ?? []) {
      skipSeqLibSet.add(`${le.user_id}:${le.anilist_id}`);
    }
  }

  const dailySeqSourceIds = Array.from(
    new Set((sequelWatchRows ?? []).map((r) => r.source_anilist_id as number)),
  ).filter((id) => Number.isInteger(id) && id > 0);
  const dailyActiveSeqSourceSet = new Set<string>();
  if (dailySeqSourceIds.length > 0) {
    const { data: activeSources } = await admin
      .from('library_entries')
      .select('user_id, anilist_id')
      .in('anilist_id', dailySeqSourceIds)
      .in('status', ['watching', 'completed']);
    for (const s of activeSources ?? []) {
      dailyActiveSeqSourceSet.add(`${s.user_id}:${s.anilist_id}`);
    }
  }

  const allIds = Array.from(
    new Set([...trackedLibraryIds, ...followsByAnime.keys(), ...seqWatchesByAnime.keys()]),
  );

  if (allIds.length > 0) {
    const { data: stateRows } = await admin
      .from('anime_watch_state')
      .select(
        'anilist_id, last_status, last_start_date, last_checked_at, next_airing_at, next_episode, last_notified_episode',
      )
      .in('anilist_id', allIds);

    const stateMap = new Map<
      number,
      {
        last_status: string | null;
        last_start_date: string | null;
        last_checked_at: string;
        next_airing_at: number | null;
        next_episode: number | null;
        last_notified_episode: number | null;
      }
    >();
    for (const s of stateRows ?? []) {
      stateMap.set(s.anilist_id as number, {
        last_status: s.last_status as string | null,
        last_start_date: s.last_start_date as string | null,
        last_checked_at: s.last_checked_at as string,
        next_airing_at: (s.next_airing_at as number | null) ?? null,
        next_episode: (s.next_episode as number | null) ?? null,
        last_notified_episode: (s.last_notified_episode as number | null) ?? null,
      });
    }

    // Prioritize never-checked or oldest-checked anime, and continue in batches within the time budget
    allIds.sort((a, b) => {
      const sa = stateMap.get(a)?.last_checked_at ?? '';
      const sb = stateMap.get(b)?.last_checked_at ?? '';
      return sa.localeCompare(sb);
    });

    for (let i = 0; i < allIds.length; i += batchSize) {
      if (nowMs() >= deadlineMs) break;

      const batchIds = allIds.slice(i, i + batchSize);
      let animeList: Anime[] = [];
      try {
        animeList = await fetchAnimeByIds(batchIds);
      } catch (err) {
        skipped += batchIds.length;
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(
          '[cron] runDailyJob batch fetch failed (skipping batch, keeping state unchanged):',
          msg,
        );
        void logNotificationError({
          admin,
          source: 'cronRunner',
          job: 'daily',
          message: `Batch AniList fetch failed: ${msg}`,
          context: { batchSize: batchIds.length },
        });
        continue;
      }
      if (animeList.length === 0) {
        skipped += batchIds.length;
        console.warn(
          '[cron] runDailyJob batch returned empty AniList response (skipping batch, keeping state unchanged)',
        );
        continue;
      }
      if (animeList.length < batchIds.length) {
        skipped += batchIds.length - animeList.length;
      }
      const nowIso = new Date(nowMs()).toISOString();
      const nowSec = Math.floor(nowMs() / 1000);
      checked += animeList.length;

      for (const anime of animeList) {
        const prev = stateMap.get(anime.id);
        const newStartDate = formatStartDateString(anime.startDate);
        const prevStartDate = prev?.last_start_date ?? null;

        // 1. Finished airing check (Watching bell ON + Plan to Watch)
        let finishedAllTerminal = true;
        if (prev?.last_status && prev.last_status !== 'FINISHED' && anime.rawStatus === 'FINISHED') {
          const finRes = await sendFinishedAiringForAnime({
            admin,
            tgMap,
            sendPhoto,
            nowMs,
            staleClaimMs,
            appUrl,
            anime,
          });
          sent += finRes.sent;
          finishedAllTerminal = finRes.allTerminal;
        }

        const pendingEpisode = hasPendingEpisode(prev);
        const samePendingEpisode =
          pendingEpisode && anime.nextEpisode?.episode === prev?.next_episode;
        const nextAiringAtToStore = pendingEpisode
          ? samePendingEpisode
            ? (anime.nextEpisode?.airingAt ?? prev?.next_airing_at ?? null)
            : (prev?.next_airing_at ?? null)
          : (anime.nextEpisode?.airingAt ?? null);
        const nextEpisodeToStore = pendingEpisode
          ? (prev?.next_episode ?? null)
          : (anime.nextEpisode?.episode ?? null);

        await admin.from('anime_watch_state').upsert(
          {
            anilist_id: anime.id,
            last_status:
              anime.rawStatus === 'FINISHED' && !finishedAllTerminal
                ? (prev?.last_status ?? null)
                : (anime.rawStatus ?? null),
            next_airing_at: nextAiringAtToStore,
            next_episode: nextEpisodeToStore,
            ...(prev
              ? {}
              : { last_notified_episode: computeInitialLastNotifiedEpisode(anime, nowSec) }),
            last_start_date: newStartDate,
            episodes_total: anime.episodes ?? null,
            last_checked_at: nowIso,
          },
          { onConflict: 'anilist_id' },
        );

        // 2. Follow & Sequel watch date confirmed / changed / started airing
        const imageUrl = pickAlertImage(anime);
        const followers = followsByAnime.get(anime.id) ?? [];
        for (const f of followers) {
          const currentFollowDate = (f.start_date as string | null) ?? prevStartDate;
          let followAlertTerminal = true;

          if (anime.rawStatus === 'RELEASING' && prev?.last_status === 'NOT_YET_RELEASED') {
            if (!f.sent_release_day) {
              const todayStr = addUtcDays(new Date(nowMs()), 0);
              const yesterdayStr = addUtcDays(new Date(nowMs()), -1);
              const res = await sendDedupedTelegramCard({
                admin,
                tgMap,
                sendPhoto,
                nowMs,
                staleClaimMs,
                userId: f.user_id as string,
                type: 'release_day',
                anilistId: anime.id,
                malId: anime.malId,
                title: anime.title,
                imageUrl,
                dedupeKey: `released-${anime.id}`,
                legacyDedupeKeys: [`release-day-${todayStr}`, `release-day-${yesterdayStr}`],
                plainMessage: `${anime.title} is now airing!`,
                htmlCaption: `<b>🎉 Now Airing</b>\n<b>${escapeTelegramHtml(anime.title)}</b>\nEpisode 1 has aired!`,
                expiresAt: new Date(nowMs() + 24 * 3600 * 1000).toISOString(),
                inlineKeyboard: buildAlertKeyboard({
                  appUrl,
                  anilistId: anime.id,
                  type: 'release_day',
                  isFollowed: true,
                }),
              });
              if (res.sent) sent += 1;
              followAlertTerminal = res.terminal;
              if (res.terminal) {
                await admin.from('release_follows').update({ sent_release_day: true }).eq('id', f.id);
              }
            }
          } else if (!isFullDate(currentFollowDate) && isFullDate(newStartDate)) {
            const label = formatStartDateLabel(newStartDate);
            const res = await sendDedupedTelegramCard({
              admin,
              tgMap,
              sendPhoto,
              nowMs,
              staleClaimMs,
              userId: f.user_id as string,
              type: 'date_confirmed',
              anilistId: anime.id,
              malId: anime.malId,
              title: anime.title,
              imageUrl,
              dedupeKey: `confirmed-${newStartDate}`,
              plainMessage: `Release date confirmed for ${anime.title}: ${label}.`,
              htmlCaption: `<b>📅 Release Date Confirmed</b>\n<b>${escapeTelegramHtml(anime.title)}</b>\nPremieres on ${escapeTelegramHtml(label)}.`,
              inlineKeyboard: buildAlertKeyboard({
                appUrl,
                anilistId: anime.id,
                type: 'date_confirmed',
                isFollowed: true,
              }),
            });
            if (res.sent) sent += 1;
            followAlertTerminal = res.terminal;
          } else if (currentFollowDate && newStartDate && currentFollowDate !== newStartDate) {
            const label = formatStartDateLabel(newStartDate);
            const res = await sendDedupedTelegramCard({
              admin,
              tgMap,
              sendPhoto,
              nowMs,
              staleClaimMs,
              userId: f.user_id as string,
              type: 'date_changed',
              anilistId: anime.id,
              malId: anime.malId,
              title: anime.title,
              imageUrl,
              dedupeKey: `changed-${currentFollowDate}-${newStartDate}`,
              plainMessage: `Release date updated for ${anime.title}: ${label}.`,
              htmlCaption: `<b>🔄 Release Date Updated</b>\n<b>${escapeTelegramHtml(anime.title)}</b>\nNew release date: ${escapeTelegramHtml(label)}.`,
              inlineKeyboard: buildAlertKeyboard({
                appUrl,
                anilistId: anime.id,
                type: 'date_changed',
                isFollowed: true,
              }),
            });
            if (res.sent) sent += 1;
            followAlertTerminal = res.terminal;
          }

          if (currentFollowDate !== newStartDate && followAlertTerminal) {
            await admin
              .from('release_follows')
              .update({
                start_date: newStartDate,
                airing_status: anime.status,
                sent_day_before: false,
                sent_release_day: false,
                updated_at: nowIso,
              })
              .eq('id', f.id);
          }
        }

        const seqWatchers = seqWatchesByAnime.get(anime.id) ?? [];
        for (const sw of seqWatchers) {
          const userId = sw.user_id as string;
          const sourceId = sw.source_anilist_id as number;
          if (
            skipSeqLibSet.has(`${userId}:${anime.id}`) ||
            !dailyActiveSeqSourceSet.has(`${userId}:${sourceId}`)
          ) {
            continue;
          }

          const currentSeqDate = (sw.start_date as string | null) ?? prevStartDate;
          let seqAlertTerminal = true;

          if (anime.rawStatus === 'RELEASING' && prev?.last_status === 'NOT_YET_RELEASED') {
            if (!sw.sent_release_day) {
              const todayStr = addUtcDays(new Date(nowMs()), 0);
              const yesterdayStr = addUtcDays(new Date(nowMs()), -1);
              const res = await sendDedupedTelegramCard({
                admin,
                tgMap,
                sendPhoto,
                nowMs,
                staleClaimMs,
                userId,
                type: 'release_day',
                anilistId: anime.id,
                malId: anime.malId,
                title: anime.title,
                imageUrl,
                dedupeKey: `released-${anime.id}`,
                legacyDedupeKeys: [`release-day-${todayStr}`, `release-day-${yesterdayStr}`],
                plainMessage: `${anime.title} is now airing!`,
                htmlCaption: `<b>🎉 Now Airing</b>\n<b>${escapeTelegramHtml(anime.title)}</b>\nEpisode 1 has aired!`,
                expiresAt: new Date(nowMs() + 24 * 3600 * 1000).toISOString(),
                inlineKeyboard: buildAlertKeyboard({
                  appUrl,
                  anilistId: anime.id,
                  type: 'release_day',
                  isFollowed: false,
                }),
              });
              if (res.sent) sent += 1;
              seqAlertTerminal = res.terminal;
              if (res.terminal) {
                await admin.from('user_sequel_watches').update({ sent_release_day: true }).eq('id', sw.id);
              }
            }
          } else if (!isFullDate(currentSeqDate) && isFullDate(newStartDate)) {
            const label = formatStartDateLabel(newStartDate);
            const res = await sendDedupedTelegramCard({
              admin,
              tgMap,
              sendPhoto,
              nowMs,
              staleClaimMs,
              userId,
              type: 'date_confirmed',
              anilistId: anime.id,
              malId: anime.malId,
              title: anime.title,
              imageUrl,
              dedupeKey: `confirmed-${newStartDate}`,
              plainMessage: `Release date confirmed for ${anime.title}: ${label}.`,
              htmlCaption: `<b>📅 Release Date Confirmed</b>\n<b>${escapeTelegramHtml(anime.title)}</b>\nPremieres on ${escapeTelegramHtml(label)}.`,
              inlineKeyboard: buildAlertKeyboard({
                appUrl,
                anilistId: anime.id,
                type: 'date_confirmed',
                isFollowed: false,
              }),
            });
            if (res.sent) sent += 1;
            seqAlertTerminal = res.terminal;
          } else if (currentSeqDate && newStartDate && currentSeqDate !== newStartDate) {
            const label = formatStartDateLabel(newStartDate);
            const res = await sendDedupedTelegramCard({
              admin,
              tgMap,
              sendPhoto,
              nowMs,
              staleClaimMs,
              userId,
              type: 'date_changed',
              anilistId: anime.id,
              malId: anime.malId,
              title: anime.title,
              imageUrl,
              dedupeKey: `changed-${currentSeqDate}-${newStartDate}`,
              plainMessage: `Release date updated for ${anime.title}: ${label}.`,
              htmlCaption: `<b>🔄 Release Date Updated</b>\n<b>${escapeTelegramHtml(anime.title)}</b>\nNew release date: ${escapeTelegramHtml(label)}.`,
              inlineKeyboard: buildAlertKeyboard({
                appUrl,
                anilistId: anime.id,
                type: 'date_changed',
                isFollowed: false,
              }),
            });
            if (res.sent) sent += 1;
            seqAlertTerminal = res.terminal;
          }

          if (currentSeqDate !== newStartDate && seqAlertTerminal) {
            await admin
              .from('user_sequel_watches')
              .update({
                start_date: newStartDate,
                airing_status: anime.status,
                sent_day_before: false,
                sent_release_day: false,
                updated_at: nowIso,
              })
              .eq('id', sw.id);
          }
        }
      }
    }
  }

  return {
    checked,
    skipped,
    totalTracked: allIds.length,
    retried: retryRes.retried,
    sent,
  };
}

export async function runSequelsJob(
  admin: ReturnType<typeof createAdminClient>,
  tgMap: Map<string, TelegramRecipient>,
  deps: CronDeps = {},
): Promise<{ sequelsChecked: number; sent: number }> {
  const nowMs = deps.nowMs ?? (() => Date.now());
  const sendPhoto = deps.sendPhoto ?? sendTelegramPhoto;
  const fetchSequelsByIds =
    deps.fetchSequelsByIds ??
    ((ids: number[]) => getAnimeSequelRelationsByIds(ids, WATCH_CHECK_REVALIDATE_SECONDS));
  const staleClaimMs = deps.staleClaimMs ?? STALE_CLAIM_MS;
  const batchSize = deps.batchSize ?? BATCH_SIZE;
  const timeBudgetMs = deps.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS;
  const deadlineMs = nowMs() + timeBudgetMs;
  const appUrl = deps.appUrl ?? getAppBaseUrl();

  let sent = 0;
  let sequelsChecked = 0;

  const { data: seqSourceRows } = await admin
    .from('library_entries')
    .select('user_id, anilist_id, status, title')
    .in('status', ['watching', 'completed']);

  const usersBySourceAnime = new Map<number, Set<string>>();
  const sourceTitleMap = new Map<number, string>();
  for (const r of seqSourceRows ?? []) {
    const aid = r.anilist_id as number;
    const set = usersBySourceAnime.get(aid) ?? new Set<string>();
    set.add(r.user_id as string);
    usersBySourceAnime.set(aid, set);
    if (!sourceTitleMap.has(aid) && typeof r.title === 'string' && r.title.trim()) {
      sourceTitleMap.set(aid, r.title.trim());
    }
  }

  const sourceIds = Array.from(usersBySourceAnime.keys());
  if (sourceIds.length === 0) {
    return { sequelsChecked, sent };
  }

  const { data: seqStateRows } = await admin
    .from('anime_watch_state')
    .select('anilist_id, known_sequel_ids, sequels_checked_at, last_checked_at')
    .in('anilist_id', sourceIds);

  const seqStateMap = new Map<
    number,
    {
      known_sequel_ids: number[] | null;
      sequels_checked_at: string | null;
      last_checked_at: string;
    }
  >();
  for (const s of seqStateRows ?? []) {
    seqStateMap.set(s.anilist_id as number, {
      known_sequel_ids: Array.isArray(s.known_sequel_ids)
        ? (s.known_sequel_ids as number[])
        : null,
      sequels_checked_at: (s.sequels_checked_at as string | null) ?? null,
      last_checked_at: s.last_checked_at as string,
    });
  }

  // Unchecked (sequels_checked_at === null or known_sequel_ids === null) first, then oldest sequels_checked_at
  sourceIds.sort((a, b) => {
    const sa = seqStateMap.get(a);
    const sb = seqStateMap.get(b);
    const aUnchecked = !sa || sa.sequels_checked_at == null || sa.known_sequel_ids === null ? 0 : 1;
    const bUnchecked = !sb || sb.sequels_checked_at == null || sb.known_sequel_ids === null ? 0 : 1;
    if (aUnchecked !== bUnchecked) return aUnchecked - bUnchecked;
    const aTime = sa?.sequels_checked_at ?? sa?.last_checked_at ?? '';
    const bTime = sb?.sequels_checked_at ?? sb?.last_checked_at ?? '';
    return aTime.localeCompare(bTime);
  });

  for (let i = 0; i < sourceIds.length; i += batchSize) {
    if (nowMs() >= deadlineMs) break;
    const batchIds = sourceIds.slice(i, i + batchSize);
    let relList: AnimeSequelRelations[] = [];
    try {
      relList = await fetchSequelsByIds(batchIds);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void logNotificationError({
        admin,
        source: 'cronRunner',
        job: 'sequels',
        message: `Sequel fetch failed: ${msg}`,
      });
      break;
    }
    sequelsChecked += relList.length;
    const nowIso = new Date(nowMs()).toISOString();

    for (const rel of relList) {
      const state = seqStateMap.get(rel.id);
      const prevKnown =
        state && state.sequels_checked_at != null && Array.isArray(state.known_sequel_ids)
          ? state.known_sequel_ids
          : null;
      const currentIds = rel.sequels.map((s) => s.id);

      // Unchecked (including existing [] rows with sequels_checked_at == null): record silently, never alert
      if (prevKnown === null) {
        await admin.from('anime_watch_state').upsert(
          {
            anilist_id: rel.id,
            known_sequel_ids: currentIds,
            sequels_checked_at: nowIso,
            last_checked_at: nowIso,
          },
          { onConflict: 'anilist_id' },
        );
        continue;
      }

      const knownSet = new Set(prevKnown);
      const newSequels = rel.sequels.filter((s) => !knownSet.has(s.id));
      // Only alert for unreleased (NOT_YET_RELEASED) sequels; airing/finished sequels record silently
      const unreleasedSequels = newSequels.filter((s) => s.rawStatus === 'NOT_YET_RELEASED');

      if (unreleasedSequels.length > 0) {
        const newSeqIds = unreleasedSequels.map((s) => s.id);
        const watcherIds = Array.from(usersBySourceAnime.get(rel.id) ?? []);
        const sourceTitle =
          rel.sourceTitle || sourceTitleMap.get(rel.id) || `Anime #${rel.id}`;
        const safeSourceTitle = escapeTelegramHtml(sourceTitle);

        const { data: userSeqLib } = await admin
          .from('library_entries')
          .select('user_id, anilist_id, status')
          .in('user_id', watcherIds)
          .in('anilist_id', newSeqIds);

        const seqLibStatus = new Map<string, string>(
          (userSeqLib ?? []).map((x) => [`${x.user_id}:${x.anilist_id}`, x.status as string]),
        );

        for (const seq of unreleasedSequels) {
          const safeTitle = escapeTelegramHtml(seq.title);
          const startDateStr = formatStartDateString(seq.startDate);
          const seqImageUrl = pickAlertImage(seq);

          for (const userId of watcherIds) {
            const existingStatus = seqLibStatus.get(`${userId}:${seq.id}`) ?? null;
            if (existingStatus === 'watching' || existingStatus === 'completed') {
              continue;
            }

            const res = await sendDedupedTelegramCard({
              admin,
              tgMap,
              sendPhoto,
              nowMs,
              staleClaimMs,
              userId,
              type: 'next_season',
              anilistId: seq.id,
              malId: seq.malId,
              title: seq.title,
              imageUrl: seqImageUrl,
              dedupeKey: `sequel-${seq.id}`,
              plainMessage: `New sequel to ${sourceTitle}: ${seq.title}`,
              htmlCaption: `<b>✨ Next Season Announced</b>\n<b>${safeTitle}</b>\nNew ${escapeTelegramHtml(seq.format || 'TV')} sequel to <b>${safeSourceTitle}</b>.`,
              inlineKeyboard: buildAlertKeyboard({
                appUrl,
                anilistId: seq.id,
                type: 'next_season',
                libraryStatus: existingStatus,
              }),
            });
            if (res.sent) sent += 1;

            await admin.from('user_sequel_watches').upsert(
              {
                user_id: userId,
                source_anilist_id: rel.id,
                sequel_anilist_id: seq.id,
                mal_id: seq.malId,
                title: seq.title,
                image_url: seqImageUrl,
                start_date: startDateStr,
                airing_status: seq.status,
                updated_at: nowIso,
              },
              { onConflict: 'user_id,sequel_anilist_id' },
            );
          }
        }
      }

      await admin.from('anime_watch_state').upsert(
        {
          anilist_id: rel.id,
          known_sequel_ids: Array.from(new Set([...prevKnown, ...currentIds])),
          sequels_checked_at: nowIso,
          last_checked_at: nowIso,
        },
        { onConflict: 'anilist_id' },
      );
    }
  }

  return { sequelsChecked, sent };
}

export async function runDubsJob(
  admin: ReturnType<typeof createAdminClient>,
  tgMap: Map<string, TelegramRecipient>,
  deps: CronDeps = {},
): Promise<{ dubsChecked: number; sent: number }> {
  const nowMs = deps.nowMs ?? (() => Date.now());
  const sendPhoto = deps.sendPhoto ?? sendTelegramPhoto;
  const fetchAnimeByIds =
    deps.fetchAnimeByIds ?? ((ids: number[]) => getAnimeByIds(ids, WATCH_CHECK_REVALIDATE_SECONDS));
  const fetchDubStatusMap = deps.fetchDubStatusMap ?? getDubStatusMapForCron;
  const staleClaimMs = deps.staleClaimMs ?? STALE_CLAIM_MS;
  const batchSize = deps.batchSize ?? BATCH_SIZE;
  const timeBudgetMs = deps.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS;
  const deadlineMs = nowMs() + timeBudgetMs;
  const appUrl = deps.appUrl ?? getAppBaseUrl();

  let sent = 0;
  let dubsChecked = 0;

  if (nowMs() >= deadlineMs) return { dubsChecked, sent };

  const { data: dubRows } = await admin
    .from('dub_watches')
    .select(
      'id, user_id, anilist_id, mal_id, title, image_url, airing_status, initial_dub_status, last_dub_status, last_checked_at, updated_at',
    )
    .not('mal_id', 'is', null);

  const activeDubRows = (dubRows ?? [])
    .filter((r) => {
      const lastDub = r.last_dub_status as DubStatus;
      const isFin = r.airing_status === 'Finished' || r.airing_status === 'FINISHED';
      return !(lastDub === 'full' && isFin);
    })
    .sort((a, b) => {
      const aTime = (a.last_checked_at as string | null) ?? '';
      const bTime = (b.last_checked_at as string | null) ?? '';
      if (aTime !== bTime) return aTime.localeCompare(bTime);
      return ((a.updated_at as string | null) ?? '').localeCompare(
        (b.updated_at as string | null) ?? '',
      );
    });

  if (activeDubRows.length === 0) {
    return { dubsChecked, sent };
  }

  const malIds = activeDubRows.map((r) => r.mal_id as number).filter((id) => id > 0);
  const dubMap = await fetchDubStatusMap(malIds);
  if (dubMap === null) {
    return { dubsChecked, sent };
  }

  const animeCache = new Map<number, Anime>();
  const needStatusIds = Array.from(
    new Set(
      activeDubRows
        .filter((r) => {
          const status = dubMap[r.mal_id as number];
          return Boolean(status && status !== 'none');
        })
        .map((r) => r.anilist_id as number),
    ),
  );

  for (let i = 0; i < needStatusIds.length; i += batchSize) {
    if (nowMs() >= deadlineMs) break;
    try {
      const list = await fetchAnimeByIds(needStatusIds.slice(i, i + batchSize));
      for (const a of list) animeCache.set(a.id, a);
    } catch {
      // Keep going; without FINISHED confirmation, we won't prematurely mark complete
    }
  }

  const nowIso = new Date(nowMs()).toISOString();
  for (const row of activeDubRows) {
    if (nowMs() >= deadlineMs) break;
    dubsChecked += 1;

    const anilistId = row.anilist_id as number;
    const malId = row.mal_id as number;
    const currentDub = dubMap[malId];
    if (!currentDub) {
      await admin
        .from('dub_watches')
        .update({ last_checked_at: nowIso })
        .eq('id', row.id);
      continue;
    }

    const initialDub = row.initial_dub_status as DubStatus;
    const lastDub = row.last_dub_status as DubStatus;
    const anime = animeCache.get(anilistId);
    const isFinished =
      anime?.rawStatus === 'FINISHED' ||
      anime?.status === 'Finished' ||
      row.airing_status === 'Finished' ||
      row.airing_status === 'FINISHED';
    const title = (row.title as string) || anime?.title || `Anime #${anilistId}`;
    const imageUrl = pickAlertImage(anime, row.image_url as string | null);
    const safeTitle = escapeTelegramHtml(title);

    let terminal = true;
    let nextLastDub: DubStatus = lastDub;
    let dubUpdated = false;

    if (lastDub === 'none' && currentDub !== 'none') {
      dubUpdated = true;
      if (initialDub !== 'none') {
        nextLastDub = currentDub;
      } else if (currentDub === 'full' && isFinished) {
        const res = await sendDedupedTelegramCard({
          admin,
          tgMap,
          sendPhoto,
          nowMs,
          staleClaimMs,
          userId: row.user_id as string,
          type: 'dub_complete',
          anilistId,
          malId,
          title,
          imageUrl,
          dedupeKey: `dub-complete-${anilistId}`,
          plainMessage: `English dub complete for ${title}.`,
          htmlCaption: `<b>🎙️ English Dub Complete</b>\n<b>${safeTitle}</b>\nThe full English dub is now available.`,
          inlineKeyboard: buildAlertKeyboard({
            appUrl,
            anilistId,
            type: 'dub_complete',
          }),
        });
        if (res.sent) sent += 1;
        terminal = res.terminal;
        if (terminal) nextLastDub = 'full';
      } else {
        const res = await sendDedupedTelegramCard({
          admin,
          tgMap,
          sendPhoto,
          nowMs,
          staleClaimMs,
          userId: row.user_id as string,
          type: 'dub_started',
          anilistId,
          malId,
          title,
          imageUrl,
          dedupeKey: `dub-started-${anilistId}`,
          plainMessage: `English dub started for ${title}.`,
          htmlCaption: `<b>🎙️ English Dub Started</b>\n<b>${safeTitle}</b>\nAn English dub is now available.`,
          inlineKeyboard: buildAlertKeyboard({
            appUrl,
            anilistId,
            type: 'dub_started',
          }),
        });
        if (res.sent) sent += 1;
        terminal = res.terminal;
        if (terminal) nextLastDub = currentDub === 'full' && !isFinished ? 'partial' : currentDub;
      }
    } else if (lastDub === 'partial' && currentDub === 'full' && isFinished) {
      dubUpdated = true;
      const res = await sendDedupedTelegramCard({
        admin,
        tgMap,
        sendPhoto,
        nowMs,
        staleClaimMs,
        userId: row.user_id as string,
        type: 'dub_complete',
        anilistId,
        malId,
        title,
        imageUrl,
        dedupeKey: `dub-complete-${anilistId}`,
        plainMessage: `English dub complete for ${title}.`,
        htmlCaption: `<b>🎙️ English Dub Complete</b>\n<b>${safeTitle}</b>\nThe full English dub is now available.`,
        inlineKeyboard: buildAlertKeyboard({
          appUrl,
          anilistId,
          type: 'dub_complete',
        }),
      });
      if (res.sent) sent += 1;
      terminal = res.terminal;
      if (terminal) nextLastDub = 'full';
    }

    await admin
      .from('dub_watches')
      .update({
        last_checked_at: nowIso,
        ...(terminal && (nextLastDub !== lastDub || anime?.status)
          ? {
              last_dub_status: nextLastDub,
              ...(dubUpdated ? { dub_updated_at: nowIso } : {}),
              ...(anime?.status ? { airing_status: anime.status } : {}),
              updated_at: nowIso,
            }
          : {}),
      })
      .eq('id', row.id);
  }

  return { dubsChecked, sent };
}
