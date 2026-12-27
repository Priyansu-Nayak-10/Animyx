import { describe, expect, it } from 'vitest';
import { buildSeriesChains } from '../chainBuilder';
import { groupCompletedEntries } from '../grouping';
import type {
  ChainNodeBrief,
  ChainNodeWithRelations,
  ClientSeriesInfo,
  GroupableLibraryEntry,
} from '../types';

function makeNode(
  id: number,
  title: string,
  opts: Partial<ChainNodeBrief> & {
    edges?: ChainNodeWithRelations['edges'];
    relationsComplete?: boolean;
  } = {},
): ChainNodeWithRelations {
  const year = opts.year ?? 2020;
  return {
    id,
    titleEnglish: opts.titleEnglish !== undefined ? opts.titleEnglish : title,
    titleRomaji: opts.titleRomaji !== undefined ? opts.titleRomaji : `${title} (Romaji)`,
    format: opts.format ?? 'TV',
    rawStatus: opts.rawStatus ?? 'FINISHED',
    episodes: opts.episodes ?? 12,
    year,
    startDate: opts.startDate ?? { year, month: 4, day: 1 },
    imageUrl: opts.imageUrl ?? `https://img.example/${id}.jpg`,
    relationsComplete: opts.relationsComplete ?? true,
    edges: opts.edges ?? [],
  };
}

function makeGraphFetcher(nodes: ChainNodeWithRelations[]) {
  const map = new Map(nodes.map((n) => [n.id, n]));
  return async (ids: number[]) =>
    ids.map((id) => map.get(id)).filter((n): n is ChainNodeWithRelations => Boolean(n));
}

function toSeriesMap(
  chains: Awaited<ReturnType<typeof buildSeriesChains>>,
): Map<number, ClientSeriesInfo> {
  const out = new Map<number, ClientSeriesInfo>();
  for (const c of chains) {
    if (c.chainStatus !== 'complete') continue;
    const info: ClientSeriesInfo = {
      rootAnilistId: c.rootAnilistId,
      title: c.title,
      hasOngoing: c.hasOngoing,
      releasedSeasonCount: c.releasedSeasonCount,
      members: c.members,
    };
    for (const m of c.members) {
      out.set(m.anilist_id, info);
    }
  }
  return out;
}

function makeEntry(
  anilist_id: number,
  title: string,
  opts: Partial<GroupableLibraryEntry> = {},
): GroupableLibraryEntry {
  return {
    anilist_id,
    title,
    rating: opts.rating ?? null,
    tags: opts.tags ?? [],
    format: opts.format ?? 'TV',
    updated_at: opts.updated_at ?? '2026-01-01T00:00:00.000Z',
  };
}

describe('buildSeriesChains', () => {
  it('groups My Hero Academia S1, S2, and S3 in chronological order with S1 as root and title', async () => {
    const s1 = makeNode(101, 'My Hero Academia', { year: 2016 });
    const s2 = makeNode(102, 'My Hero Academia Season 2', { year: 2017 });
    const s3 = makeNode(103, 'My Hero Academia Season 3', { year: 2018 });
    s1.edges = [{ relationType: 'SEQUEL', node: s2 }];
    s2.edges = [
      { relationType: 'PREQUEL', node: s1 },
      { relationType: 'SEQUEL', node: s3 },
    ];
    s3.edges = [{ relationType: 'PREQUEL', node: s2 }];

    const s1s2Chains = await buildSeriesChains([102, 101], makeGraphFetcher([s1, s2, s3]));
    expect(s1s2Chains).toHaveLength(1);
    const chain = s1s2Chains[0];
    expect(chain.chainStatus).toBe('complete');
    expect(chain.rootAnilistId).toBe(101);
    expect(chain.title).toBe('My Hero Academia');
    expect(chain.releasedSeasonCount).toBe(3);
    expect(chain.members.map((m) => m.anilist_id)).toEqual([101, 102, 103]);

    // Adding S3 keeps the same root ID and order
    const entries = [
      makeEntry(102, 'My Hero Academia Season 2', { updated_at: '2026-02-01T00:00:00Z' }),
      makeEntry(101, 'My Hero Academia', { updated_at: '2026-01-01T00:00:00Z' }),
      makeEntry(103, 'My Hero Academia Season 3', { updated_at: '2026-03-01T00:00:00Z' }),
    ];
    const groupedOff = groupCompletedEntries(entries, toSeriesMap(s1s2Chains), {
      stackEnabled: false,
    });
    expect(groupedOff.orderedEntries.map((e) => e.anilist_id)).toEqual([101, 102, 103]);
    expect(groupedOff.animeCount).toBe(3);
    expect(groupedOff.cardCount).toBe(3);
    expect(groupedOff.groups).toHaveLength(3);

    const groupedOn = groupCompletedEntries(entries, toSeriesMap(s1s2Chains), {
      stackEnabled: true,
    });
    expect(groupedOn.animeCount).toBe(3);
    expect(groupedOn.cardCount).toBe(1);
    expect(groupedOn.groups).toHaveLength(1);
    expect(groupedOn.groups[0].title).toBe('My Hero Academia');
    expect(groupedOn.groups[0].latestUpdatedAt).toBe('2026-03-01T00:00:00Z');
  });

  it('bridges Demon Slayer TV seasons through Mugen Train movie without merging the movie', async () => {
    const s1 = makeNode(201, 'Demon Slayer: Kimetsu no Yaiba', { year: 2019 });
    const movie = makeNode(202, 'Demon Slayer - Mugen Train Movie', {
      format: 'MOVIE',
      episodes: 1,
      year: 2020,
    });
    const arc = makeNode(203, 'Demon Slayer: Mugen Train Arc', {
      format: 'TV',
      episodes: 7,
      year: 2021,
      startDate: { year: 2021, month: 10, day: 10 },
    });
    const s2 = makeNode(204, 'Demon Slayer: Entertainment District Arc', {
      format: 'TV',
      episodes: 11,
      year: 2021,
      startDate: { year: 2021, month: 12, day: 5 },
    });

    s1.edges = [{ relationType: 'SEQUEL', node: movie }];
    movie.edges = [
      { relationType: 'PREQUEL', node: s1 },
      { relationType: 'SEQUEL', node: arc },
    ];
    arc.edges = [
      { relationType: 'PREQUEL', node: movie },
      { relationType: 'SEQUEL', node: s2 },
    ];
    s2.edges = [{ relationType: 'PREQUEL', node: arc }];

    const chains = await buildSeriesChains([201, 202, 203, 204], makeGraphFetcher([s1, movie, arc, s2]));
    expect(chains).toHaveLength(1);
    expect(chains[0].chainStatus).toBe('complete');
    expect(chains[0].releasedSeasonCount).toBe(3); // TV/ONA only, excludes movie

    const entries = [
      makeEntry(204, 'Entertainment District Arc', { updated_at: '2026-04-01T00:00:00Z' }),
      makeEntry(202, 'Mugen Train Movie', { format: 'MOVIE', updated_at: '2026-02-01T00:00:00Z' }),
      makeEntry(201, 'Demon Slayer S1', { updated_at: '2026-01-01T00:00:00Z' }),
      makeEntry(203, 'Mugen Train Arc', { updated_at: '2026-03-01T00:00:00Z' }),
    ];

    const grouped = groupCompletedEntries(entries, toSeriesMap(chains), {
      stackEnabled: true,
    });
    const stack = grouped.groups.find((g) => g.kind === 'stack');
    const movieCard = grouped.groups.find((g) => g.entries[0].anilist_id === 202);

    expect(stack).toBeDefined();
    expect(stack?.entries.map((e) => e.anilist_id)).toEqual([201, 203, 204]);
    expect(movieCard?.kind).toBe('single');
    expect(grouped.cardCount).toBe(2); // 1 stack (3 TV seasons) + 1 standalone movie
  });

  it('marks chains exceeding 30 nodes as oversized with empty members', async () => {
    const nodes: ChainNodeWithRelations[] = [];
    for (let i = 1; i <= 32; i++) {
      nodes.push(makeNode(1000 + i, `Long Series Part ${i}`, { year: 2000 + i }));
    }
    for (let i = 0; i < nodes.length; i++) {
      const edges: ChainNodeWithRelations['edges'] = [];
      if (i > 0) edges.push({ relationType: 'PREQUEL', node: nodes[i - 1] });
      if (i < nodes.length - 1) edges.push({ relationType: 'SEQUEL', node: nodes[i + 1] });
      nodes[i].edges = edges;
    }

    const chains = await buildSeriesChains([1001, 1002], makeGraphFetcher(nodes));
    expect(chains).toHaveLength(1);
    expect(chains[0].chainStatus).toBe('oversized');
    expect(chains[0].members).toEqual([]);
  });

  it('never marks incomplete relations responses or errors as complete', async () => {
    const a = makeNode(301, 'Broken A', { relationsComplete: false });
    const chains = await buildSeriesChains([301], makeGraphFetcher([a]));
    expect(chains[0].chainStatus).toBe('incomplete');
    expect(chains[0].members).toEqual([]);

    const errorChains = await buildSeriesChains([302], async () => {
      throw new Error('AniList 429');
    });
    expect(errorChains[0].chainStatus).toBe('error');
    expect(errorChains[0].members).toEqual([]);
  });

  it('falls back to Romaji title when English title is missing and ignores unreleased seasons in count', async () => {
    const s1 = makeNode(401, 'Ignored', {
      titleEnglish: null,
      titleRomaji: 'Boku no Anime',
      year: 2022,
      rawStatus: 'FINISHED',
    });
    const s2 = makeNode(402, 'Season 2', {
      titleEnglish: 'My Anime 2',
      year: 2027,
      rawStatus: 'NOT_YET_RELEASED',
    });
    s1.edges = [{ relationType: 'SEQUEL', node: s2 }];
    s2.edges = [{ relationType: 'PREQUEL', node: s1 }];

    const chains = await buildSeriesChains([401], makeGraphFetcher([s1, s2]));
    expect(chains[0].title).toBe('Boku no Anime');
    expect(chains[0].releasedSeasonCount).toBe(1);
    expect(chains[0].hasOngoing).toBe(true);
  });

  it('keeps a standalone anime as a single item', async () => {
    const solo = makeNode(501, 'Solo Show', { year: 2023 });
    const chains = await buildSeriesChains([501], makeGraphFetcher([solo]));
    const grouped = groupCompletedEntries(
      [makeEntry(501, 'Solo Show')],
      toSeriesMap(chains),
    );
    expect(grouped.groups).toHaveLength(1);
    expect(grouped.groups[0].kind).toBe('single');
  });

  it('changes root ID cleanly when an earlier prequel is discovered', async () => {
    const prequel = makeNode(600, 'Origin Series', { year: 2015 });
    const s1 = makeNode(601, 'Main Series', { year: 2018 });
    prequel.edges = [{ relationType: 'SEQUEL', node: s1 }];
    s1.edges = [{ relationType: 'PREQUEL', node: prequel }];

    const chains = await buildSeriesChains([601], makeGraphFetcher([prequel, s1]));
    expect(chains[0].rootAnilistId).toBe(600);
    expect(chains[0].title).toBe('Origin Series');
  });
});

describe('groupCompletedEntries filtering, exclusions, and sorting', () => {
  const seriesInfo: ClientSeriesInfo = {
    rootAnilistId: 1,
    title: 'Alpha Series',
    hasOngoing: false,
    releasedSeasonCount: 3,
    members: [
      {
        anilist_id: 1,
        title: 'Alpha S1',
        format: 'TV',
        raw_status: 'FINISHED',
        episodes: 12,
        year: 2020,
        start_date_key: 20200401,
        image_url: null,
        position: 0,
        is_main_season: true,
      },
      {
        anilist_id: 2,
        title: 'Alpha S2: Final Arc',
        format: 'TV',
        raw_status: 'FINISHED',
        episodes: 12,
        year: 2021,
        start_date_key: 20210401,
        image_url: null,
        position: 1,
        is_main_season: true,
      },
    ],
  };

  const seriesMap = new Map<number, ClientSeriesInfo>([
    [1, seriesInfo],
    [2, seriesInfo],
  ]);

  it('filters individual seasons first (search & tag), then groups', () => {
    const entries = [
      makeEntry(1, 'Alpha S1', { tags: ['peak'], updated_at: '2026-01-01T00:00:00Z' }),
      makeEntry(2, 'Alpha S2: Final Arc', { tags: ['rewatch'], updated_at: '2026-02-01T00:00:00Z' }),
    ];

    const bySearch = groupCompletedEntries(entries, seriesMap, { search: 'Final Arc' });
    expect(bySearch.animeCount).toBe(1);
    expect(bySearch.groups[0].kind).toBe('single');
    expect(bySearch.groups[0].entries[0].anilist_id).toBe(2);

    const byTag = groupCompletedEntries(entries, seriesMap, { tagFilter: 'peak' });
    expect(byTag.animeCount).toBe(1);
    expect(byTag.groups[0].entries[0].anilist_id).toBe(1);
  });

  it('respects excludedIds ("Remove from stack")', () => {
    const entries = [
      makeEntry(1, 'Alpha S1'),
      makeEntry(2, 'Alpha S2: Final Arc'),
    ];
    const grouped = groupCompletedEntries(entries, seriesMap, {
      excludedIds: new Set([2]),
      stackEnabled: true,
    });
    expect(grouped.cardCount).toBe(2);
    expect(grouped.groups.every((g) => g.kind === 'single')).toBe(true);
  });

  it('sorts by rating using average of rated seasons only, placing unrated items last', () => {
    const entries = [
      makeEntry(1, 'Alpha S1', { rating: 8, updated_at: '2026-01-01T00:00:00Z' }),
      makeEntry(2, 'Alpha S2: Final Arc', { rating: null, updated_at: '2026-01-02T00:00:00Z' }),
      makeEntry(99, 'Beta Show', { rating: 9, updated_at: '2026-01-03T00:00:00Z' }),
      makeEntry(100, 'Gamma Unrated', { rating: null, updated_at: '2026-05-01T00:00:00Z' }),
    ];
    const grouped = groupCompletedEntries(entries, seriesMap, { sortBy: 'rating' });
    expect(grouped.groups.map((g) => g.title)).toEqual([
      'Beta Show',
      'Alpha Series', // average of rated seasons only = 8 (not 4!)
      'Gamma Unrated',
    ]);
  });

  it('updates stack to a single card when a season is removed from Completed', () => {
    const entries = [makeEntry(1, 'Alpha S1')];
    const grouped = groupCompletedEntries(entries, seriesMap, { stackEnabled: true });
    expect(grouped.groups).toHaveLength(1);
    expect(grouped.groups[0].kind).toBe('single');
    expect(grouped.animeCount).toBe(1);
    expect(grouped.cardCount).toBe(1);
  });

  it('places seasons side by side as individual cards when stackEnabled is false', () => {
    const entries = [
      makeEntry(2, 'Alpha S2: Final Arc', { updated_at: '2026-02-01T00:00:00Z' }),
      makeEntry(1, 'Alpha S1', { updated_at: '2026-01-01T00:00:00Z' }),
      makeEntry(99, 'Standalone Show', { updated_at: '2026-01-15T00:00:00Z' }),
    ];
    const grouped = groupCompletedEntries(entries, seriesMap, { stackEnabled: false });
    expect(grouped.animeCount).toBe(3);
    expect(grouped.cardCount).toBe(3);
    expect(grouped.groups).toHaveLength(3);
    expect(grouped.groups.every((g) => g.kind === 'single' && g.entries.length === 1)).toBe(true);
    expect(grouped.groups.map((g) => g.entries[0].anilist_id)).toEqual([1, 2, 99]);
    expect(grouped.orderedEntries.map((e) => e.anilist_id)).toEqual([1, 2, 99]);
  });

  it('filters typeFilter=movies and typeFilter=series cleanly around series stacks', () => {
    const entries = [
      makeEntry(1, 'Alpha S1', { format: 'TV' }),
      makeEntry(2, 'Alpha S2', { format: 'TV' }),
      makeEntry(3, 'Alpha Movie', { format: 'MOVIE' }),
      makeEntry(99, 'Unknown Format Show', { format: null }),
    ];

    const moviesOnly = groupCompletedEntries(entries, seriesMap, { typeFilter: 'movies' });
    expect(moviesOnly.animeCount).toBe(1);
    expect(moviesOnly.cardCount).toBe(1);
    expect(moviesOnly.groups[0].kind).toBe('single');
    expect(moviesOnly.groups[0].entries[0].anilist_id).toBe(3);

    const seriesOnly = groupCompletedEntries(entries, seriesMap, { typeFilter: 'series' });
    expect(seriesOnly.animeCount).toBe(3);
    expect(seriesOnly.cardCount).toBe(2);
    const stack = seriesOnly.groups.find((g) => g.kind === 'stack');
    expect(stack?.entries.map((e) => e.anilist_id)).toEqual([1, 2]);
    expect(seriesOnly.groups.some((g) => g.entries[0].anilist_id === 99)).toBe(true);
  });

  it('shows a stack under All tags when any season has a tag, and filters by tag cleanly', () => {
    const entries = [
      makeEntry(1, 'Alpha S1', { format: 'TV', tags: ['Peak'] }),
      makeEntry(2, 'Alpha S2', { format: 'TV', tags: [] }),
      makeEntry(99, 'Other Show', { format: 'TV', tags: ['Chill'] }),
    ];

    const allTags = groupCompletedEntries(entries, seriesMap, { tagFilter: '' });
    const stack = allTags.groups.find((g) => g.kind === 'stack');
    expect(stack?.entries.map((e) => e.anilist_id)).toEqual([1, 2]);

    const filtered = groupCompletedEntries(entries, seriesMap, { tagFilter: 'Peak' });
    expect(filtered.groups).toHaveLength(1);
    expect(filtered.groups[0].entries.map((e) => e.anilist_id)).toEqual([1]);

    const unmatched = groupCompletedEntries(entries, seriesMap, { tagFilter: 'Missing' });
    expect(unmatched.groups).toHaveLength(0);
  });
});
