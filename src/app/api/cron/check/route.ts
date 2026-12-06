import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAnimeWatchSnapshot } from '@/lib/jikan/client';
import { getAnimeTitle, getPosterUrl } from '@/lib/utils';
import { sendTelegramAlert, timingSafeCompare, type AlertType } from '@/lib/notifications';

const MAX_PER_RUN = 40;

function isAuthorizedCron(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim() || '';
  const auth = req.headers.get('authorization') || '';
  const [scheme, token] = auth.trim().split(/\s+/);
  if (!/^Bearer$/i.test(scheme || '') || !token) return false;
  return timingSafeCompare(token, secret);
}

interface CandidateAlert {
  userId: string;
  type: AlertType;
  malId: number;
  title: string;
  imageUrl: string | null;
  message: string;
  dedupeKey: string;
}

async function runCheck(req: NextRequest) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const admin = createAdminClient();
  let checked = 0;
  let alertsCreated = 0;
  let telegramSent = 0;
  const errors: string[] = [];

  try {
    // 1. Collect distinct mal_ids from wishlist (any alert flag on) and library (watching/completed)
    const [wishRes, libRes, stateRes] = await Promise.all([
      admin
        .from('wishlist')
        .select('user_id, mal_id, alert_new_release, alert_next_season, alert_finished')
        .or('alert_new_release.eq.true,alert_next_season.eq.true,alert_finished.eq.true'),
      admin
        .from('library_entries')
        .select('user_id, mal_id, status')
        .in('status', ['watching', 'completed']),
      admin.from('anime_watch_state').select('mal_id, last_status, last_sequel_mal_id, last_checked_at'),
    ]);

    const wishRows = wishRes.data ?? [];
    const libRows = libRes.data ?? [];
    const stateMap = new Map(
      (stateRes.data ?? []).map((s) => [s.mal_id as number, s]),
    );

    const distinctIds = new Set<number>();
    for (const w of wishRows) distinctIds.add(w.mal_id);
    for (const l of libRows) distinctIds.add(l.mal_id);

    // Order by last_checked_at ascending (never-checked first)
    const orderedIds = Array.from(distinctIds)
      .sort((a, b) => {
        const sa = stateMap.get(a)?.last_checked_at;
        const sb = stateMap.get(b)?.last_checked_at;
        if (!sa && !sb) return 0;
        if (!sa) return -1;
        if (!sb) return 1;
        return new Date(sa).getTime() - new Date(sb).getTime();
      })
      .slice(0, MAX_PER_RUN);

    const pendingAlerts: CandidateAlert[] = [];

    // 2. Check sequentially through Jikan queue (no parallel bursts)
    for (const malId of orderedIds) {
      try {
        const { anime, relations } = await getAnimeWatchSnapshot(malId);
        checked += 1;

        const currentStatus = anime.status || null;
        const title = getAnimeTitle(anime);
        const imageUrl = getPosterUrl(anime) || null;
        const prev = stateMap.get(malId);

        // Find any Sequel entry
        const sequelEntry = relations
          .filter((r) => r.relation.toLowerCase() === 'sequel')
          .flatMap((r) => r.entry)
          .find((e) => e.type === 'anime');
        const currentSequelId = sequelEntry?.mal_id ?? null;

        // First sighting: record state with NO alert
        if (!prev) {
          await admin.from('anime_watch_state').upsert(
            {
              mal_id: malId,
              last_status: currentStatus,
              last_sequel_mal_id: currentSequelId,
              last_checked_at: new Date().toISOString(),
            },
            { onConflict: 'mal_id' },
          );
          continue;
        }

        const prevStatus = (prev.last_status || '').toLowerCase();
        const nextStatus = (currentStatus || '').toLowerCase();
        const watchersWish = wishRows.filter((w) => w.mal_id === malId);
        const watchersLib = libRows.filter((l) => l.mal_id === malId);

        // Rule A: new_release (Not yet aired -> Currently Airing / Finished)
        if (prevStatus.includes('not yet') && (nextStatus.includes('currently') || nextStatus.includes('finished'))) {
          for (const w of watchersWish) {
            if (w.alert_new_release) {
              pendingAlerts.push({
                userId: w.user_id,
                type: 'new_release',
                malId,
                title,
                imageUrl,
                message: `${title} has started airing!`,
                dedupeKey: 'started_airing',
              });
            }
          }
        }

        // Rule B: next_season (new sequel announced OR known sequel starts airing)
        if (currentSequelId && currentSequelId !== prev.last_sequel_mal_id) {
          const recipientIds = new Set<string>();
          for (const w of watchersWish) if (w.alert_next_season) recipientIds.add(w.user_id);
          for (const l of watchersLib) recipientIds.add(l.user_id);

          for (const userId of recipientIds) {
            pendingAlerts.push({
              userId,
              type: 'next_season',
              malId,
              title,
              imageUrl,
              message: `Sequel announced for ${title}: ${sequelEntry?.name || 'New Season'}!`,
              dedupeKey: `${currentSequelId}:announced`,
            });
          }
        } else if (currentSequelId) {
          // Check if known sequel started airing
          try {
            const seqSnap = await getAnimeWatchSnapshot(currentSequelId);
            const seqStatus = (seqSnap.anime.status || '').toLowerCase();
            if (seqStatus.includes('currently')) {
              const recipientIds = new Set<string>();
              for (const w of watchersWish) if (w.alert_next_season) recipientIds.add(w.user_id);
              for (const l of watchersLib) recipientIds.add(l.user_id);

              for (const userId of recipientIds) {
                pendingAlerts.push({
                  userId,
                  type: 'next_season',
                  malId,
                  title,
                  imageUrl,
                  message: `Sequel ${getAnimeTitle(seqSnap.anime)} has started airing!`,
                  dedupeKey: `${currentSequelId}:airing`,
                });
              }
            }
          } catch {
            // non-fatal sequel check error
          }
        }

        // Rule C: finished_airing (status -> Finished Airing)
        if (!prevStatus.includes('finished') && nextStatus.includes('finished')) {
          const recipientIds = new Set<string>();
          for (const w of watchersWish) if (w.alert_finished) recipientIds.add(w.user_id);
          for (const l of watchersLib) if (l.status === 'watching') recipientIds.add(l.user_id);

          for (const userId of recipientIds) {
            pendingAlerts.push({
              userId,
              type: 'finished_airing',
              malId,
              title,
              imageUrl,
              message: `${title} has finished airing!`,
              dedupeKey: 'finished_airing',
            });
          }
        }

        await admin.from('anime_watch_state').upsert(
          {
            mal_id: malId,
            last_status: currentStatus,
            last_sequel_mal_id: currentSequelId,
            last_checked_at: new Date().toISOString(),
          },
          { onConflict: 'mal_id' },
        );
      } catch (err) {
        errors.push(`mal_id ${malId}: ${err instanceof Error ? err.message : 'check failed'}`);
      }
    }

    // 3. Insert alerts with ON CONFLICT DO NOTHING and send Telegram for newly inserted rows
    if (pendingAlerts.length > 0) {
      const userIds = [...new Set(pendingAlerts.map((a) => a.userId))];
      const { data: tgRows } = await admin
        .from('telegram_links')
        .select('user_id, chat_id, send_enabled')
        .in('user_id', userIds)
        .eq('send_enabled', true);

      const tgMap = new Map(
        (tgRows ?? [])
          .filter((r) => Boolean(r.chat_id))
          .map((r) => [r.user_id as string, r.chat_id as string]),
      );

      for (const alert of pendingAlerts) {
        try {
          const { data: inserted, error: insertErr } = await admin
            .from('alerts')
            .upsert(
              {
                user_id: alert.userId,
                type: alert.type,
                mal_id: alert.malId,
                title: alert.title,
                image_url: alert.imageUrl,
                message: alert.message,
                dedupe_key: alert.dedupeKey,
                read: false,
              },
              { onConflict: 'user_id,type,mal_id,dedupe_key', ignoreDuplicates: true },
            )
            .select('id');

          if (insertErr) {
            errors.push(`alert insert (${alert.malId}): ${insertErr.message}`);
            continue;
          }

          if (inserted && inserted.length > 0) {
            alertsCreated += 1;
            const chatId = tgMap.get(alert.userId);
            if (chatId) {
              const tgRes = await sendTelegramAlert({
                userId: alert.userId,
                chatId,
                type: alert.type,
                malId: alert.malId,
                title: alert.title,
                message: alert.message,
              });
              if (tgRes.ok) telegramSent += 1;
              else if (tgRes.error) errors.push(`telegram (${alert.userId}): ${tgRes.error}`);
            }
          }
        } catch (err) {
          errors.push(`alert dispatch: ${err instanceof Error ? err.message : 'failed'}`);
        }
      }
    }

    return NextResponse.json({ checked, alertsCreated, telegramSent, errors });
  } catch (err) {
    return NextResponse.json(
      {
        checked,
        alertsCreated,
        telegramSent,
        errors: [...errors, err instanceof Error ? err.message : 'Cron check failed'],
      },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  return runCheck(req);
}

export async function GET(req: NextRequest) {
  return runCheck(req);
}
