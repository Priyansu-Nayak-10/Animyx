import type { VercelRequest, VercelResponse } from '@vercel/node';
import { isAdminKeyValid } from '../_lib/auth.js';
import { dispatchUserNotification } from '../_lib/notify.js';
import { getSupabaseAdmin } from '../_lib/supabaseAdmin.js';

const ANILIST = 'https://graphql.anilist.co';

const BATCH_AIRING_QUERY = `
query ($airingAtGreater: Int, $airingAtLesser: Int, $page: Int) {
  Page(page: $page, perPage: 50) {
    pageInfo { hasNextPage }
    airingSchedules(airingAt_greater: $airingAtGreater, airingAt_lesser: $airingAtLesser, sort: TIME) {
      episode
      airingAt
      media {
        id
        idMal
        episodes
        status
        title { english romaji }
        trailer { id site }
      }
    }
  }
}
`;

interface AniListScheduleNode {
  episode: number;
  airingAt: number;
  media: {
    id: number;
    idMal: number | null;
    episodes: number | null;
    status: string | null;
    title?: { english?: string | null; romaji?: string | null };
    trailer?: { id?: string | null; site?: string | null } | null;
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!isAdminKeyValid(req)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const supabase = getSupabaseAdmin();
  const nowSec = Math.floor(Date.now() / 1000);
  const windowStart = nowSec - 30 * 60; // 30m lookback for recently aired episodes
  const windowEnd = nowSec + 7 * 24 * 3600; // 7-day lookahead for calendar cache

  const allNodes: AniListScheduleNode[] = [];
  for (let page = 1; page <= 3; page++) {
    const alRes = await fetch(ANILIST, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        query: BATCH_AIRING_QUERY,
        variables: { airingAtGreater: windowStart, airingAtLesser: windowEnd, page },
      }),
    });
    if (!alRes.ok) break;
    const json = (await alRes.json()) as {
      data?: { Page?: { pageInfo?: { hasNextPage?: boolean }; airingSchedules?: AniListScheduleNode[] } };
    };
    const nodes = json.data?.Page?.airingSchedules ?? [];
    allNodes.push(...nodes);
    if (!json.data?.Page?.pageInfo?.hasNextPage) break;
  }

  // Upsert shared airing_schedule_cache
  const cacheRows = allNodes
    .filter((n) => n.media?.idMal)
    .map((n) => ({
      mal_id: n.media.idMal as number,
      anilist_id: n.media.id,
      episode: n.episode,
      airing_at: new Date(n.airingAt * 1000).toISOString(),
      title: n.media.title?.english || n.media.title?.romaji || `Anime #${n.media.idMal}`,
      trailer_url:
        n.media.trailer?.site === 'youtube' && n.media.trailer?.id
          ? `https://www.youtube.com/watch?v=${n.media.trailer.id}`
          : null,
      status: n.media.status || null,
      updated_at: new Date().toISOString(),
    }));

  if (cacheRows.length > 0) {
    await supabase.from('airing_schedule_cache').upsert(cacheRows, { onConflict: 'mal_id,episode' });
  }

  // Match recently aired episodes (airingAt <= nowSec) against user libraries
  const recentlyAired = cacheRows.filter((r) => new Date(r.airing_at).getTime() <= Date.now());
  let alertsSent = 0;

  if (recentlyAired.length > 0) {
    const malIds = [...new Set(recentlyAired.map((r) => r.mal_id))];
    const { data: followers } = await supabase
      .from('followed_anime')
      .select('user_id, mal_id, title, status, total_episodes, last_known_episode')
      .in('mal_id', malIds)
      .in('status', ['watching', 'plan']);

    for (const row of followers ?? []) {
      const match = recentlyAired.find((r) => r.mal_id === row.mal_id);
      if (!match) continue;
      if (match.episode <= (row.last_known_episode || 0)) continue;

      const title = row.title || match.title;
      const isPremiere = row.status === 'plan' && match.episode === 1;
      const isFinale =
        row.total_episodes > 0 && match.episode >= row.total_episodes && row.status === 'watching';

      const eventType = isPremiere ? 'premiere' : isFinale ? 'finished_airing' : 'new_episode';
      const eventKey = `${eventType}:${row.mal_id}:ep${match.episode}`;
      const message = isPremiere
        ? `${title} just premiered (Episode 1)!`
        : isFinale
          ? `${title} finished airing (Episode ${match.episode}). Move it to Completed?`
          : `${title} Episode ${match.episode} is now out!`;

      const result = await dispatchUserNotification({
        userId: row.user_id,
        eventKey,
        type: eventType,
        malId: row.mal_id,
        message,
        payload: {
          episode: match.episode,
          action: isFinale ? 'prompt_complete' : undefined,
        },
      });

      if (result.sent) alertsSent += 1;

      await supabase
        .from('followed_anime')
        .update({ last_known_episode: match.episode, updated_at: new Date().toISOString() })
        .eq('user_id', row.user_id)
        .eq('mal_id', row.mal_id);
    }
  }

  return res.status(200).json({
    ok: true,
    cachedSchedules: cacheRows.length,
    alertsSent,
    timestamp: new Date().toISOString(),
  });
}
