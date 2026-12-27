/**
 * Backfills `library_entries.studios` from AniList (main studios only) for rows where `studios IS NULL`.
 * Usage: node --env-file=.env.local scripts/backfill-library-studios.mjs
 */

import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

if (!url || !serviceKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

const ANILIST_QUERY = `
  query BackfillStudios($ids: [Int]) {
    Page(page: 1, perPage: 50) {
      media(id_in: $ids, type: ANIME) {
        id
        studios(isMain: true) {
          nodes {
            name
          }
        }
      }
    }
  }
`;

async function fetchStudiosBatch(ids) {
  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query: ANILIST_QUERY, variables: { ids } }),
  });
  if (!res.ok) {
    throw new Error(`AniList HTTP ${res.status}`);
  }
  const json = await res.json();
  const map = new Map();
  for (const m of json?.data?.Page?.media ?? []) {
    const names = Array.from(
      new Set((m?.studios?.nodes ?? []).map((n) => n?.name?.trim()).filter(Boolean)),
    );
    map.set(m.id, names);
  }
  return map;
}

async function main() {
  const { data: rows, error } = await supabase
    .from('library_entries')
    .select('anilist_id')
    .is('studios', null);

  if (error) {
    console.error('Failed to query library_entries:', error.message);
    process.exit(1);
  }

  const uniqueIds = Array.from(new Set((rows ?? []).map((r) => r.anilist_id)));
  console.log(`Found ${uniqueIds.length} unique anime IDs to backfill.`);

  let updated = 0;
  for (let i = 0; i < uniqueIds.length; i += 50) {
    const chunk = uniqueIds.slice(i, i + 50);
    const studioMap = await fetchStudiosBatch(chunk);

    for (const id of chunk) {
      const studios = studioMap.get(id) ?? [];
      const { error: upErr } = await supabase
        .from('library_entries')
        .update({ studios })
        .eq('anilist_id', id)
        .is('studios', null);
      if (upErr) {
        console.warn(`Failed updating anilist_id=${id}:`, upErr.message);
      } else {
        updated += 1;
      }
    }

    if (i + 50 < uniqueIds.length) {
      await new Promise((r) => setTimeout(r, 800));
    }
  }

  console.log(`Backfill complete. Updated ${updated} unique anime IDs.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
