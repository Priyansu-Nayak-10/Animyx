import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getSupabaseAdmin } from '../_lib/supabaseAdmin.js';

const JIKAN = process.env.JIKAN_API_URL?.trim() || 'https://api.jikan.moe/v4';
const ANILIST = 'https://graphql.anilist.co';

const AIRING_SCHEDULE_QUERY = `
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
        coverImage { large medium }
        trailer { id site }
        genres
      }
    }
  }
}
`;

function setEdgeCache(res: VercelResponse, maxAgeSec = 1800, swrSec = 86400) {
  res.setHeader('Cache-Control', `public, s-maxage=${maxAgeSec}, stale-while-revalidate=${swrSec}`);
}

async function fetchJikan(path: string, params?: Record<string, string>) {
  const url = new URL(`${JIKAN}${path}`);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v) url.searchParams.set(k, v);
    }
  }
  const resp = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
  if (!resp.ok) throw new Error(`Jikan error ${resp.status}`);
  return resp.json();
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawSlug = req.query.slug;
  const parts = Array.isArray(rawSlug) ? rawSlug : rawSlug ? [rawSlug] : [];
  const head = parts[0] || '';

  try {
    // 1. /api/anime/top
    if (head === 'top') {
      const page = String(req.query.page || '1');
      const limit = String(req.query.limit || '24');
      const data = await fetchJikan('/top/anime', { page, limit, sfw: 'true' });
      setEdgeCache(res, 3600);
      return res.status(200).json(data);
    }

    // 2. /api/anime/airing
    if (head === 'airing') {
      const limit = String(req.query.limit || '24');
      const data = await fetchJikan('/seasons/now', { limit, sfw: 'true' });
      setEdgeCache(res, 1800);
      return res.status(200).json(data);
    }

    // 3. /api/anime/upcoming
    if (head === 'upcoming') {
      const page = String(req.query.page || '1');
      const limit = String(req.query.limit || '24');
      const data = await fetchJikan('/seasons/upcoming', { page, limit, sfw: 'true' });
      setEdgeCache(res, 3600);
      return res.status(200).json(data);
    }

    // 4. /api/anime/search
    if (head === 'search') {
      const params: Record<string, string> = {
        q: String(req.query.q || '').trim(),
        page: String(req.query.page || '1'),
        limit: String(req.query.limit || '24'),
        sfw: 'true',
        order_by: String(req.query.order_by || 'members'),
        sort: String(req.query.sort || 'desc'),
      };
      for (const key of ['genres', 'type', 'status', 'min_episodes', 'max_episodes'] as const) {
        const val = req.query[key];
        if (typeof val === 'string' && val.trim()) params[key] = val.trim();
      }
      const data = await fetchJikan('/anime', params);
      setEdgeCache(res, 1800);
      return res.status(200).json(data);
    }

    // 5. /api/anime/season/:year/:season
    if (head === 'season' && parts[1] && parts[2]) {
      const year = parts[1];
      const season = parts[2].toLowerCase();
      const page = String(req.query.page || '1');
      const data = await fetchJikan(`/seasons/${year}/${season}`, { page, sfw: 'true' });
      setEdgeCache(res, 3600);
      return res.status(200).json(data);
    }

    // 6. /api/anime/calendar — 7-day airing schedule from AniList (with Supabase cache)
    if (head === 'calendar') {
      const nowSec = Math.floor(Date.now() / 1000);
      const startSec = nowSec - 6 * 3600;
      const endSec = nowSec + 7 * 24 * 3600;

      const alRes = await fetch(ANILIST, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query: AIRING_SCHEDULE_QUERY,
          variables: { airingAtGreater: startSec, airingAtLesser: endSec, page: 1 },
        }),
      });
      if (!alRes.ok) throw new Error(`AniList error ${alRes.status}`);
      const alJson = (await alRes.json()) as {
        data?: { Page?: { airingSchedules?: Array<Record<string, unknown>> } };
      };
      const schedules = alJson.data?.Page?.airingSchedules ?? [];
      setEdgeCache(res, 900, 3600);
      return res.status(200).json({ data: schedules });
    }

    // 7. /api/anime/:malId
    const malId = Number.parseInt(head, 10);
    if (Number.isFinite(malId) && malId > 0) {
      const [detailRes, relRes] = await Promise.allSettled([
        fetchJikan(`/anime/${malId}/full`),
        fetchJikan(`/anime/${malId}/relations`),
      ]);
      if (detailRes.status !== 'fulfilled') {
        return res.status(404).json({ error: 'Anime not found' });
      }
      const detail = detailRes.value as { data?: Record<string, unknown> };
      const relations = relRes.status === 'fulfilled' ? (relRes.value as { data?: unknown[] }).data ?? [] : [];

      // Also check airing_schedule_cache for exact next airing timestamp
      let nextAiring: { episode: number; airing_at: string } | null = null;
      try {
        const supabase = getSupabaseAdmin();
        const { data: sched } = await supabase
          .from('airing_schedule_cache')
          .select('episode, airing_at')
          .eq('mal_id', malId)
          .gte('airing_at', new Date().toISOString())
          .order('airing_at', { ascending: true })
          .limit(1)
          .maybeSingle();
        if (sched) nextAiring = sched;
      } catch {
        // non-fatal
      }

      setEdgeCache(res, 3600);
      return res.status(200).json({
        data: {
          ...(detail.data || {}),
          relations,
          nextAiring,
        },
      });
    }

    return res.status(404).json({ error: 'Unknown anime route' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Upstream API error';
    return res.status(502).json({ error: message });
  }
}
