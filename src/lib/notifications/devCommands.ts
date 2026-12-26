import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminUserId } from '@/lib/auth/roles';
import { escapeTelegramHtml, getAppBaseUrl } from '@/lib/notifications/telegram';
import { buildCronStatusHtml } from '@/lib/notifications/cronStatus';
import { getCachedPopularAnimeIndex } from '@/lib/anilist/searchIndex';
import { rankSearchResults } from '@/lib/anilist/searchRank';
import { searchReleasedAnimeWithCorrection } from '@/lib/anilist/searchTypo';
import {
  getAnimeByIds,
  getAnimeSequelRelationsByIds,
  WATCH_CHECK_REVALIDATE_SECONDS,
} from '@/lib/anilist/client';
import { getDubStatusMap } from '@/lib/dubs/mydublist';

export const DEV_ONLY_COMMANDS = new Set([
  '/jobs',
  '/logs',
  '/stats',
  '/animecheck',
  '/testepisode',
  '/testfinal',
  '/testsequel',
  '/testdub',
]);

export async function resolveAuthorizedDevChat(
  admin: ReturnType<typeof createAdminClient>,
  chatId: string,
): Promise<{ authorized: boolean; adminUserId: string | null }> {
  const envChatId = process.env.DEV_TELEGRAM_CHAT_ID?.trim();
  const { data: link } = await admin
    .from('telegram_links')
    .select('user_id')
    .eq('bot_env', 'dev')
    .eq('chat_id', chatId)
    .maybeSingle();

  const linkedUserId = (link?.user_id as string | undefined) ?? null;
  if (linkedUserId && isAdminUserId(linkedUserId)) {
    return { authorized: true, adminUserId: linkedUserId };
  }
  if (envChatId && chatId === envChatId) {
    return { authorized: true, adminUserId: linkedUserId };
  }
  return { authorized: false, adminUserId: null };
}

function formatAge(iso: string | null | undefined, nowMs: number): string {
  if (!iso) return 'never';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  const mins = Math.max(0, Math.round((nowMs - ms) / 60_000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 48) return `${hours}h ${mins % 60}m ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export async function buildDevJobsHtml(
  admin: ReturnType<typeof createAdminClient>,
  nowMs: number = Date.now(),
): Promise<string> {
  const jobTypes = ['episodes', 'daily', 'sequels', 'dubs', 'digest'] as const;
  const [jobResults, watchdogRes] = await Promise.all([
    Promise.all(
      jobTypes.map((job) =>
        admin
          .from('cron_job_runs')
          .select('job, status, started_at, finished_at, alerts_sent, alerts_failed')
          .eq('job', job)
          .order('started_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ),
    ),
    admin
      .from('cron_observability_state')
      .select('key, is_alerting, last_alerted_at, last_recovered_at, updated_at')
      .in('key', ['watchdog_episodes', 'watchdog_daily', 'watchdog_sequels', 'watchdog_dubs']),
  ]);

  const lines = ['<b>Cron Jobs &amp; Watchdog</b>', ''];
  jobTypes.forEach((job, i) => {
    const row = jobResults[i]?.data;
    if (!row) {
      lines.push(`• <code>${job}</code>: No runs recorded`);
      return;
    }
    const ts = (row.finished_at ?? row.started_at) as string;
    const icon = row.status === 'success' ? '✅' : row.status === 'failed' ? '❌' : '⏳';
    lines.push(
      `• <code>${escapeTelegramHtml(job)}</code>: ${icon} ${escapeTelegramHtml(String(row.status))} (${escapeTelegramHtml(formatAge(ts, nowMs))}, sent=${row.alerts_sent ?? 0}, fail=${row.alerts_failed ?? 0})`,
    );
  });

  lines.push('', '<b>Watchdog State</b>');
  const wdRows = watchdogRes.data ?? [];
  if (wdRows.length === 0) {
    lines.push('• Healthy (no watchdog alerts recorded)');
  } else {
    for (const w of wdRows) {
      const stateLabel = w.is_alerting ? '🚨 Alerting' : '✅ Healthy';
      lines.push(
        `• <code>${escapeTelegramHtml(String(w.key))}</code>: ${stateLabel} (${escapeTelegramHtml(formatAge(w.updated_at as string, nowMs))})`,
      );
    }
  }

  return lines.join('\n');
}

export async function buildDevLogsHtml(
  admin: ReturnType<typeof createAdminClient>,
): Promise<string> {
  const { data: rows } = await admin
    .from('error_log')
    .select('id, source, job, message, created_at')
    .order('created_at', { ascending: false })
    .limit(10);

  if (!rows || rows.length === 0) {
    return '<b>Recent Error Logs (0)</b>\n\nNo errors logged.';
  }

  const lines = rows.map((r) => {
    const ts = String(r.created_at ?? '').slice(0, 16).replace('T', ' ');
    const src = escapeTelegramHtml(String(r.source ?? 'unknown'));
    const job = r.job ? `/${escapeTelegramHtml(String(r.job))}` : '';
    const msg = escapeTelegramHtml(String(r.message ?? '').slice(0, 140));
    return `• <code>${escapeTelegramHtml(ts)}</code> [${src}${job}]\n  <code>${msg}</code>`;
  });

  return `<b>Recent Error Logs (${rows.length})</b>\n\n${lines.join('\n')}`;
}

export async function buildDevStatsHtml(
  admin: ReturnType<typeof createAdminClient>,
  nowMs: number = Date.now(),
): Promise<string> {
  const since24h = new Date(nowMs - 24 * 3600_000).toISOString();
  const since7d = new Date(nowMs - 7 * 86400_000).toISOString();

  const [
    { count: userCount },
    { count: linkedCount },
    { data: alerts7d },
  ] = await Promise.all([
    admin.from('profiles').select('id', { count: 'exact', head: true }),
    admin
      .from('telegram_links')
      .select('user_id', { count: 'exact', head: true })
      .eq('send_enabled', true)
      .not('chat_id', 'is', null),
    admin
      .from('alerts')
      .select('type, sent_at')
      .eq('status', 'sent')
      .gte('sent_at', since7d),
  ]);

  const byType7d: Record<string, number> = {};
  const byType24h: Record<string, number> = {};
  let total24h = 0;
  let total7d = 0;

  for (const a of alerts7d ?? []) {
    const t = String(a.type ?? 'unknown');
    total7d += 1;
    byType7d[t] = (byType7d[t] ?? 0) + 1;
    if (a.sent_at && String(a.sent_at) >= since24h) {
      total24h += 1;
      byType24h[t] = (byType24h[t] ?? 0) + 1;
    }
  }

  const types = Array.from(new Set([...Object.keys(byType7d)])).sort();
  const breakdown =
    types.length === 0
      ? '• No sent alerts in last 7d'
      : types.map((t) => `• <code>${escapeTelegramHtml(t)}</code>: 24h=${byType24h[t] ?? 0} | 7d=${byType7d[t] ?? 0}`).join('\n');

  return [
    '<b>Animyx System Stats</b>',
    `• Users: <b>${userCount ?? 0}</b>`,
    `• Linked active chats: <b>${linkedCount ?? 0}</b>`,
    `• Alerts sent: 24h=<b>${total24h}</b> | 7d=<b>${total7d}</b>`,
    '',
    '<b>Sent Alerts by Type</b>',
    breakdown,
  ].join('\n');
}

export function buildDevTestAlertHtml(
  kind: 'episode' | 'final' | 'sequel' | 'dub',
): string {
  const appUrl = getAppBaseUrl();
  if (kind === 'episode') {
    return [
      '<b>[TEST] 📺 New Episode</b>',
      '<b>Sample Anime Title</b>',
      'Episode 5 / 12 has aired!',
      `<a href="${escapeTelegramHtml(appUrl)}">Open in Animyx</a>`,
      '<i>Sample test alert — no real state modified.</i>',
    ].join('\n');
  }
  if (kind === 'final') {
    return [
      '<b>[TEST] 🏁 Finished Airing</b>',
      '<b>Sample Anime Title</b>',
      '12 episodes have aired.',
      `<a href="${escapeTelegramHtml(appUrl)}">Open in Animyx</a>`,
      '<i>Sample test alert — no real state modified.</i>',
    ].join('\n');
  }
  if (kind === 'sequel') {
    return [
      '<b>[TEST] ✨ Next Season Announced</b>',
      '<b>Sample Anime Season 2</b>',
      'New TV sequel to <b>Sample Anime Title</b>.',
      `<a href="${escapeTelegramHtml(appUrl)}">Open in Animyx</a>`,
      '<i>Sample test alert — no real state modified.</i>',
    ].join('\n');
  }
  return [
    '<b>[TEST] 🎙️ English Dub Started</b>',
    '<b>Sample Anime Title</b>',
    'An English dub is now available.',
    `<a href="${escapeTelegramHtml(appUrl)}">Open in Animyx</a>`,
    '<i>Sample test alert — no real state modified.</i>',
  ].join('\n');
}

function escapeIlikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export async function buildAnimeCheckHtml(
  admin: ReturnType<typeof createAdminClient>,
  arg: string,
): Promise<string> {
  const clean = arg.trim().slice(0, 100);
  if (!clean) {
    return 'Usage: <code>/animecheck &lt;anilist_id or title&gt;</code>';
  }

  let anilistId: number | null = /^\d+$/.test(clean) ? Number(clean) : null;
  let title = '';
  let malId: number | null = null;
  let status = 'Unknown';
  let episodes: number | null = null;
  let source = 'cache';

  if (anilistId === null) {
    const escapedClean = escapeIlikePattern(clean);
    const { data: libMatch } = await admin
      .from('library_entries')
      .select('anilist_id, mal_id, title, airing_status, episodes_total')
      .ilike('title', `%${escapedClean}%`)
      .limit(1)
      .maybeSingle();

    if (libMatch) {
      anilistId = libMatch.anilist_id as number;
      malId = (libMatch.mal_id as number | null) ?? null;
      title = (libMatch.title as string | null) ?? '';
      status = (libMatch.airing_status as string | null) ?? 'Unknown';
      episodes = (libMatch.episodes_total as number | null) ?? null;
    } else {
      const idx = await getCachedPopularAnimeIndex().catch(() => []);
      const ranked = idx.length > 0 ? rankSearchResults([], clean, 1, idx) : [];
      if (ranked.length > 0) {
        anilistId = ranked[0].id;
        malId = ranked[0].malId;
        title = ranked[0].title;
        status = ranked[0].status;
        episodes = ranked[0].episodes;
      } else {
        const live = await searchReleasedAnimeWithCorrection({ q: clean, page: 1, limit: 1 }, true).catch(
          () => null,
        );
        const first = live?.data?.[0];
        if (first) {
          source = 'live AniList';
          anilistId = first.id;
          malId = first.malId;
          title = first.title;
          status = first.status;
          episodes = first.episodes;
        }
      }
    }
  }

  if (!anilistId) {
    return `No anime found for <b>${escapeTelegramHtml(clean)}</b>.`;
  }

  const { data: watchState } = await admin
    .from('anime_watch_state')
    .select(
      'last_status, next_airing_at, next_episode, last_notified_episode, episodes_total, known_sequel_ids, sequels_checked_at, last_checked_at',
    )
    .eq('anilist_id', anilistId)
    .maybeSingle();

  if (!title || !watchState) {
    const liveAnime = await getAnimeByIds([anilistId], WATCH_CHECK_REVALIDATE_SECONDS).catch(() => []);
    if (liveAnime[0]) {
      source = watchState ? source : 'live AniList';
      title = title || liveAnime[0].title;
      malId = malId ?? liveAnime[0].malId;
      status = liveAnime[0].rawStatus ?? liveAnime[0].status;
      episodes = episodes ?? liveAnime[0].episodes;
    }
  }

  let dubLabel = 'Unknown (no MAL ID)';
  if (malId) {
    const dubMap = await getDubStatusMap([malId]).catch(() => ({}) as Record<number, string>);
    const d = dubMap[malId] ?? 'none';
    dubLabel = d === 'full' ? 'Full DUB' : d === 'partial' ? 'Partial DUB' : 'SUB only (none)';
  }

  const knownSeqs = Array.isArray(watchState?.known_sequel_ids)
    ? (watchState.known_sequel_ids as number[])
    : null;
  let seqText = knownSeqs ? `${knownSeqs.length} (${knownSeqs.join(', ') || 'none'})` : 'not cached';
  if (!knownSeqs) {
    const rels = await getAnimeSequelRelationsByIds([anilistId], WATCH_CHECK_REVALIDATE_SECONDS).catch(
      () => [],
    );
    if (rels[0]) {
      seqText = `${rels[0].sequels.length} (${rels[0].sequels.map((s) => s.id).join(', ') || 'none'})`;
    }
  }

  const nextEpText = watchState?.next_episode
    ? `Ep ${watchState.next_episode} @ ${watchState.next_airing_at ? new Date((watchState.next_airing_at as number) * 1000).toISOString() : 'TBA'}`
    : 'None cached';

  return [
    `<b>Anime Check: ${escapeTelegramHtml(title || `Anime #${anilistId}`)}</b>`,
    `• Source: ${escapeTelegramHtml(source)}`,
    `• IDs: AniList=<code>${anilistId}</code> | MAL=<code>${malId ?? 'none'}</code>`,
    `• Status: <code>${escapeTelegramHtml(String(watchState?.last_status ?? status))}</code> | Episodes: ${watchState?.episodes_total ?? episodes ?? '?'}`,
    `• Next Airing: <code>${escapeTelegramHtml(nextEpText)}</code> (last notified: ${watchState?.last_notified_episode ?? 'none'})`,
    `• SUB/DUB: ${escapeTelegramHtml(dubLabel)}`,
    `• Sequels: <code>${escapeTelegramHtml(seqText)}</code>`,
    `• Last cache refresh: <code>${escapeTelegramHtml(String(watchState?.last_checked_at ?? 'never'))}</code>`,
  ].join('\n');
}

export async function buildDevCronStatusHtml(adminUserId: string | null): Promise<string> {
  return buildCronStatusHtml(adminUserId ?? '');
}

export async function buildDevLiveStatusLine(
  admin: ReturnType<typeof createAdminClient>,
  nowMs: number = Date.now(),
): Promise<string> {
  try {
    const jobTypes = ['episodes', 'daily', 'sequels', 'dubs', 'digest'] as const;
    const [jobResults, watchdogRes, lastSyncRes] = await Promise.all([
      Promise.all(
        jobTypes.map((job) =>
          admin
            .from('cron_job_runs')
            .select('job, status, finished_at, started_at')
            .eq('job', job)
            .order('started_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
        ),
      ),
      admin
        .from('cron_observability_state')
        .select('key, is_alerting')
        .in('key', ['watchdog_episodes', 'watchdog_daily', 'watchdog_sequels', 'watchdog_dubs']),
      admin
        .from('cron_job_runs')
        .select('finished_at, started_at')
        .in('job', ['episodes', 'daily', 'all'])
        .eq('status', 'success')
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    for (const r of jobResults) {
      if (r.error) return 'status unavailable';
    }
    if (watchdogRes.error || lastSyncRes.error) {
      return 'status unavailable';
    }

    for (let i = 0; i < jobTypes.length; i += 1) {
      const row = jobResults[i]?.data;
      if (row?.status === 'failed') {
        return `🔴 ${escapeTelegramHtml(jobTypes[i])} (failed)`;
      }
    }

    for (const w of watchdogRes.data ?? []) {
      if (w.is_alerting) {
        const name = String(w.key).replace('watchdog_', '');
        return `🔴 ${escapeTelegramHtml(name)} (stale)`;
      }
    }

    const lastSyncIso = (lastSyncRes.data?.finished_at ?? lastSyncRes.data?.started_at) as string | undefined;
    if (!lastSyncIso) {
      return '🟢 all jobs healthy (no runs yet)';
    }
    return `🟢 all jobs healthy (last sync ${escapeTelegramHtml(formatAge(lastSyncIso, nowMs))})`;
  } catch {
    return 'status unavailable';
  }
}
