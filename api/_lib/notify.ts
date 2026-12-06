import webpush from 'web-push';
import { getSupabaseAdmin } from './supabaseAdmin.js';

export type NotificationEventType =
  | 'new_episode'
  | 'premiere'
  | 'sequel_announced'
  | 'sequel_airing'
  | 'finished_airing'
  | 'dub_available'
  | 'schedule_delay'
  | 'weekly_digest';

export interface DispatchNotificationInput {
  userId: string;
  eventKey: string;
  type: NotificationEventType;
  malId?: number | null;
  message: string;
  payload?: Record<string, unknown>;
}

let vapidConfigured = false;
function ensureVapid(): boolean {
  if (vapidConfigured) return true;
  const pub = process.env.VAPID_PUBLIC_KEY?.trim();
  const priv = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!pub || !priv) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT?.trim() || 'mailto:admin@animyx.app', pub, priv);
  vapidConfigured = true;
  return true;
}

function isWithinQuietHours(
  enabled: boolean,
  start: string,
  end: string,
  timezone: string,
): boolean {
  if (!enabled) return false;
  try {
    const nowParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
    const [h, m] = nowParts.split(':').map(Number);
    const nowMin = h * 60 + m;
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    const startMin = sh * 60 + sm;
    const endMin = eh * 60 + em;

    if (startMin <= endMin) {
      return nowMin >= startMin && nowMin < endMin;
    }
    return nowMin >= startMin || nowMin < endMin;
  } catch {
    return false;
  }
}

export async function dispatchUserNotification(input: DispatchNotificationInput): Promise<{ sent: boolean; reason?: string }> {
  const supabase = getSupabaseAdmin();

  // 1. Load user notification preferences
  const { data: prefs } = await supabase
    .from('user_notification_prefs')
    .select('channels, events, quiet_hours_enabled, quiet_start, quiet_end, timezone')
    .eq('user_id', input.userId)
    .maybeSingle();

  const events = (prefs?.events as Record<string, boolean> | undefined) ?? {};
  if (events[input.type] === false) {
    return { sent: false, reason: 'event_disabled' };
  }

  const channels = (prefs?.channels as Record<string, boolean> | undefined) ?? {
    in_app: true,
    web_push: false,
    telegram: false,
  };

  // 2. Dedupe via (user_id, event_key) unique constraint; triggers Supabase Realtime on insert
  if (channels.in_app !== false) {
    const { data: inserted, error } = await supabase
      .from('notifications')
      .upsert(
        {
          user_id: input.userId,
          event_key: input.eventKey,
          type: input.type,
          mal_id: input.malId ?? null,
          message: input.message,
          payload: input.payload ?? {},
        },
        { onConflict: 'user_id,event_key', ignoreDuplicates: true },
      )
      .select('id');

    if (error) throw error;
    if (!inserted || inserted.length === 0) {
      return { sent: false, reason: 'duplicate_event' };
    }
  }

  const inQuietHours = isWithinQuietHours(
    Boolean(prefs?.quiet_hours_enabled),
    String(prefs?.quiet_start || '23:00'),
    String(prefs?.quiet_end || '07:00'),
    String(prefs?.timezone || 'UTC'),
  );

  if (inQuietHours) {
    return { sent: true, reason: 'quiet_hours_external_suppressed' };
  }

  // 3. Web Push
  if (channels.web_push && ensureVapid()) {
    const { data: subs } = await supabase
      .from('push_subscriptions')
      .select('endpoint, p256dh, auth')
      .eq('user_id', input.userId);

    if (subs?.length) {
      const pushPayload = JSON.stringify({
        title: 'Animyx Alert',
        message: input.message,
        type: input.type,
        url: input.malId ? `/anime/${input.malId}` : '/dashboard',
      });

      await Promise.allSettled(
        subs.map(async (sub) => {
          try {
            await webpush.sendNotification(
              { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
              pushPayload,
            );
          } catch (err: unknown) {
            const statusCode = (err as { statusCode?: number })?.statusCode;
            if (statusCode === 404 || statusCode === 410) {
              await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
            }
          }
        }),
      );
    }
  }

  // 4. Telegram
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (channels.telegram && botToken) {
    const { data: tg } = await supabase
      .from('user_telegram')
      .select('chat_id, is_active')
      .eq('user_id', input.userId)
      .maybeSingle();

    if (tg?.is_active && tg.chat_id) {
      await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: tg.chat_id,
          text: `ANIMYX • ${input.message}`,
          disable_web_page_preview: true,
        }),
      }).catch(() => {});
    }
  }

  return { sent: true };
}
