/**
 * Read-only local report for Stacked Seasons (Stage 1).
 *
 * - Runs BEFORE migration 0016 is applied.
 * - Reads ONLY completed rows from public.library_entries using .env.local.
 * - Writes NOTHING to Supabase and prints NO keys, tokens, or secrets.
 *
 * Usage:
 *   node --env-file=.env.local scripts/report-series-groups.mjs
 *   node --env-file=.env.local scripts/report-series-groups.mjs --user=<user_id_or_email>
 */

import { createClient } from '@supabase/supabase-js';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const MAX_CHAIN_SIZE = 30;
const REQUEST_TIMEOUT_MS = 9000;
const MIN_START_SPACING_MS = 700;
const RETRY_DELAYS_MS = [500, 1200];

const MAIN_FORMATS = new Set(['TV', 'ONA']);
const BRIDGE_FORMATS = new Set(['TV', 'ONA', 'MOVIE', 'OVA', 'SPECIAL', 'TV_SHORT']);

const CHAIN_NODE_FIELDS = `
  id
  type
  format
  status
  episodes
  seasonYear
  startDate { year month day }
  title { english romaji }
`;

const CHAIN_QUERY = `
  query AnimeChainRelations($ids: [Int], $perPage: Int) {
    Page(page: 1, perPage: $perPage) {
      media(id_in: $ids, type: ANIME, isAdult: false) {
        ${CHAIN_NODE_FIELDS}
        relations {
          edges {
            relationType
            node {
              ${CHAIN_NODE_FIELDS}
            }
          }
        }
      }
    }
  }
`;

let lastStartAt = 0;

async function waitSpacing() {
  const waitMs = Math.max(0, MIN_START_SPACING_MS - (Date.now() - lastStartAt));
  if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
  lastStartAt = Date.now();
}

function preferredTitle(node) {
  return node.titleEnglish?.trim() || node.titleRomaji?.trim() || `Anime #${node.id}`;
}

function startDateKey(node) {
  const y = node.startDate?.year ?? node.year ?? null;
  if (!y) return Number.MAX_SAFE_INTEGER;
  const m = node.startDate?.month >= 1 && node.startDate?.month <= 12 ? node.startDate.month : 13;
  const d = node.startDate?.day >= 1 && node.startDate?.day <= 31 ? node.startDate.day : 32;
  return y * 10000 + m * 100 + d;
}

function toBrief(raw) {
  return {
    id: raw.id,
    titleEnglish: raw.title?.english?.trim() || null,
    titleRomaji: raw.title?.romaji?.trim() || null,
    format: raw.format ?? null,
    rawStatus: raw.status ?? null,
    episodes: typeof raw.episodes === 'number' ? raw.episodes : null,
    year: raw.startDate?.year ?? raw.seasonYear ?? null,
    startDate: raw.startDate ?? null,
  };
}

async function fetchAniListBatch(ids) {
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    await waitSpacing();
    try {
      const res = await fetch(ANILIST_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query: CHAIN_QUERY, variables: { ids, perPage: ids.length } }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (res.ok) {
        const json = await res.json();
        if (json.errors?.length) {
          const status = json.errors[0]?.status;
          if ((status === 429 || status >= 500) && attempt < RETRY_DELAYS_MS.length) {
            await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt] + 250));
            continue;
          }
          throw new Error('AniList GraphQL error');
        }
        const out = [];
        for (const m of json.data?.Page?.media ?? []) {
          const relationsComplete = Boolean(m.relations && Array.isArray(m.relations.edges));
          const edges = [];
          const seen = new Set();
          if (relationsComplete) {
            for (const e of m.relations.edges) {
              const rel = e.relationType;
              const node = e.node;
              if (!node || node.type !== 'ANIME') continue;
              if (rel !== 'PREQUEL' && rel !== 'SEQUEL') continue;
              const key = `${rel}:${node.id}`;
              if (seen.has(key)) continue;
              seen.add(key);
              edges.push({ relationType: rel, node: toBrief(node) });
            }
          }
          out.push({ ...toBrief(m), relationsComplete, edges });
        }
        return out;
      }

      if ((res.status === 429 || res.status >= 500) && attempt < RETRY_DELAYS_MS.length) {
        const retryAfter = Number(res.headers.get('retry-after'));
        const delayMs =
          Number.isFinite(retryAfter) && retryAfter >= 0
            ? Math.min(retryAfter * 1000, 30000)
            : RETRY_DELAYS_MS[attempt] + Math.floor(Math.random() * 250);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      throw new Error(`AniList HTTP ${res.status}`);
    } catch (err) {
      if (attempt < RETRY_DELAYS_MS.length) {
        await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt] + 250));
        continue;
      }
      throw err;
    }
  }
  return [];
}

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceKey) {
    console.error('Missing required Supabase environment variables in .env.local.');
    process.exit(1);
  }

  const userArg = process.argv.find((a) => a.startsWith('--user='))?.slice('--user='.length).trim();

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Read-only lookup of user(s)
  let targetUserId = null;
  if (userArg) {
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userArg)) {
      targetUserId = userArg;
    } else {
      const { data: usersPage, error: usersErr } = await admin.auth.admin.listUsers();
      if (usersErr) {
        console.error('Could not look up user by email.');
        process.exit(1);
      }
      const match = (usersPage.users ?? []).find(
        (u) => (u.email || '').toLowerCase() === userArg.toLowerCase(),
      );
      if (!match) {
        console.error('No matching user found for --user filter.');
        process.exit(1);
      }
      targetUserId = match.id;
    }
  }

  let query = admin
    .from('library_entries')
    .select('user_id, anilist_id, title, format, rating, updated_at')
    .eq('status', 'completed');

  if (targetUserId) {
    query = query.eq('user_id', targetUserId);
  }

  const { data: rows, error } = await query;
  if (error) {
    console.error('Failed to read completed library_entries.');
    process.exit(1);
  }

  if (!rows || rows.length === 0) {
    console.log('No completed library entries found.');
    return;
  }

  const distinctUsers = Array.from(new Set(rows.map((r) => r.user_id)));
  if (!targetUserId && distinctUsers.length > 1) {
    console.log(`Found ${distinctUsers.length} users with completed entries.`);
    console.log('Re-run with --user=<user_id_or_email> to inspect a single library.');
    for (const uid of distinctUsers) {
      const count = rows.filter((r) => r.user_id === uid).length;
      console.log(`  - ${uid}: ${count} completed anime`);
    }
    return;
  }

  const entryById = new Map(rows.map((r) => [r.anilist_id, r]));
  const seedIds = Array.from(entryById.keys()).filter((id) => Number.isInteger(id) && id > 0);
  console.log(`Analyzing ${seedIds.length} completed anime from AniList (read-only)...\n`);

  const nodeCache = new Map();
  const fetchedIds = new Set();
  const failedIds = new Set();

  async function ensureFetched(ids) {
    const pending = Array.from(new Set(ids)).filter((id) => !fetchedIds.has(id));
    for (let i = 0; i < pending.length; i += 50) {
      const chunk = pending.slice(i, i + 50);
      for (const id of chunk) fetchedIds.add(id);
      const res = await fetchAniListBatch(chunk);
      const returned = new Set();
      for (const n of res) {
        returned.add(n.id);
        nodeCache.set(n.id, n);
      }
      for (const id of chunk) {
        if (!returned.has(id)) failedIds.add(id);
      }
    }
  }

  const chains = [];
  const assigned = new Set();

  for (const seedId of seedIds) {
    if (assigned.has(seedId)) continue;
    const componentIds = new Set([seedId]);
    const componentNodes = new Map();
    const frontier = new Set([seedId]);
    let oversized = false;
    let incompleteReason = null;

    while (frontier.size > 0) {
      const wave = Array.from(frontier);
      frontier.clear();
      try {
        await ensureFetched(wave);
      } catch (err) {
        incompleteReason = err instanceof Error ? err.message : 'AniList request failed';
        break;
      }

      for (const id of wave) {
        if (failedIds.has(id)) {
          incompleteReason = `Missing node ${id} (adult/deleted/unavailable)`;
          continue;
        }
        const full = nodeCache.get(id);
        if (!full || !full.relationsComplete) {
          incompleteReason = `Incomplete relations for ${id}`;
          continue;
        }
        componentNodes.set(full.id, full);
        for (const edge of full.edges) {
          if (!BRIDGE_FORMATS.has(edge.node.format)) continue;
          if (!componentIds.has(edge.node.id)) {
            if (componentIds.size >= MAX_CHAIN_SIZE) {
              oversized = true;
              break;
            }
            componentIds.add(edge.node.id);
            componentNodes.set(edge.node.id, edge.node);
            frontier.add(edge.node.id);
          }
        }
        if (oversized) break;
      }
      if (oversized) break;
    }

    const memberSeeds = seedIds.filter((id) => componentIds.has(id));
    if (oversized || !incompleteReason) {
      for (const id of componentIds) assigned.add(id);
    }

    if (oversized) {
      chains.push({ status: 'oversized', seeds: memberSeeds, reason: `> ${MAX_CHAIN_SIZE} nodes` });
      continue;
    }
    if (incompleteReason) {
      assigned.add(seedId);
      chains.push({ status: 'incomplete', seeds: memberSeeds, reason: incompleteReason });
      continue;
    }

    const sorted = Array.from(componentNodes.values()).sort((a, b) => {
      const ka = startDateKey(a);
      const kb = startDateKey(b);
      return ka !== kb ? ka - kb : a.id - b.id;
    });
    const main = sorted.filter((n) => MAIN_FORMATS.has(n.format));
    const releasedMain = main.filter((n) => n.rawStatus && n.rawStatus !== 'NOT_YET_RELEASED');
    const titleNode = releasedMain[0] ?? main[0] ?? sorted[0];
    const completedMain = main.filter((n) => entryById.has(n.id));
    const bridges = sorted.filter((n) => !MAIN_FORMATS.has(n.format));

    chains.push({
      status: 'complete',
      title: preferredTitle(titleNode),
      rootId: (main[0] ?? sorted[0]).id,
      releasedMainCount: releasedMain.length,
      totalNodes: sorted.length,
      completedMain,
      allMain: main,
      bridges,
      seeds: memberSeeds,
    });
  }

  const stacks = chains.filter((c) => c.status === 'complete' && c.completedMain.length >= 2);
  const singleMain = chains.filter((c) => c.status === 'complete' && c.completedMain.length < 2);
  const oversized = chains.filter((c) => c.status === 'oversized');
  const incomplete = chains.filter((c) => c.status === 'incomplete');

  const stackedAnimeCount = stacks.reduce((sum, s) => sum + s.completedMain.length, 0);
  const estimatedCards = seedIds.length - stackedAnimeCount + stacks.length;

  console.log('=== SUMMARY ===');
  console.log(`Completed anime:       ${seedIds.length}`);
  console.log(`Groups (2+ seasons):   ${stacks.length} (${stackedAnimeCount} seasons stacked)`);
  console.log(`Estimated grid cards:  ${estimatedCards}`);
  console.log(`Single/non-stack:      ${singleMain.length} chains`);
  console.log(`Oversized (>30):       ${oversized.length}`);
  console.log(`Incomplete/skipped:    ${incomplete.length}`);

  console.log('\n=== GROUPS FOUND (2+ completed TV/ONA seasons) ===');
  for (const s of stacks.sort((a, b) => a.title.localeCompare(b.title))) {
    console.log(
      `\n• ${s.title} [root=${s.rootId}] — ${s.completedMain.length} of ${s.releasedMainCount} released seasons (${s.totalNodes} chain nodes)`,
    );
    for (const m of s.completedMain) {
      console.log(`    [WATCHED] #${m.id} (${m.format}, ${m.year ?? 'TBA'}, ${m.rawStatus ?? '?'}) ${preferredTitle(m)}`);
    }
    const unwatchedMain = s.allMain.filter((m) => !entryById.has(m.id));
    for (const m of unwatchedMain) {
      console.log(`    [other]   #${m.id} (${m.format}, ${m.year ?? 'TBA'}, ${m.rawStatus ?? '?'}) ${preferredTitle(m)}`);
    }
    for (const b of s.bridges) {
      const watchedTag = entryById.has(b.id) ? 'WATCHED-UNSTACKED' : 'bridge';
      console.log(`    [${watchedTag}] #${b.id} (${b.format}, ${b.year ?? 'TBA'}) ${preferredTitle(b)}`);
    }
  }

  if (oversized.length > 0) {
    console.log('\n=== OVERSIZED (>30 nodes, left unstacked) ===');
    for (const o of oversized) {
      const labels = o.seeds.map((id) => entryById.get(id)?.title || `#${id}`).join(', ');
      console.log(`  - ${o.reason}: ${labels}`);
    }
  }

  if (incomplete.length > 0) {
    console.log('\n=== INCOMPLETE / SKIPPED (left unstacked) ===');
    for (const inc of incomplete) {
      const labels = inc.seeds.map((id) => entryById.get(id)?.title || `#${id}`).join(', ');
      console.log(`  - ${inc.reason}: ${labels}`);
    }
  }
}

main().catch((err) => {
  console.error('Report failed:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
