import { isMainSeasonFormat } from './chainBuilder';
import {
  matchesLibraryType,
  type LibraryTypeFilter,
} from '@/components/library/libraryUtils';
import type {
  ClientSeriesInfo,
  GroupableLibraryEntry,
  LibraryCardGroup,
  SeriesMemberRecord,
} from './types';

type SeriesSortKey = 'updated' | 'title' | 'rating';

export interface GroupCompletedOptions {
  search?: string;
  tagFilter?: string;
  typeFilter?: LibraryTypeFilter;
  sortBy?: SeriesSortKey;
  /** Per-user excluded anilist_ids ("Remove from stack"). */
  excludedIds?: Set<number>;
  /** When false, every entry stays its own card, with seasons of a series placed side by side. */
  stackEnabled?: boolean;
}

export interface GroupCompletedResult<T extends GroupableLibraryEntry> {
  groups: LibraryCardGroup<T>[];
  /** Flattened entries in display order (seasons of a series stay side by side). */
  orderedEntries: T[];
  /** Total matched completed anime entries. */
  animeCount: number;
  /** Total cards when stacked (groups.length). */
  cardCount: number;
}

function computeAverageRating<T extends GroupableLibraryEntry>(
  entries: T[],
): number | null {
  let sum = 0;
  let count = 0;
  for (const e of entries) {
    if (typeof e.rating === 'number' && Number.isFinite(e.rating) && e.rating > 0) {
      sum += e.rating;
      count += 1;
    }
  }
  if (count === 0) return null;
  return sum / count;
}

function computeLatestUpdatedAt<T extends GroupableLibraryEntry>(entries: T[]): string {
  let latest = '';
  for (const e of entries) {
    if (e.updated_at && e.updated_at > latest) {
      latest = e.updated_at;
    }
  }
  return latest;
}

function getEffectiveFormat<T extends GroupableLibraryEntry>(
  entry: T,
  member: SeriesMemberRecord | undefined,
): string | null {
  return member?.format ?? entry.format ?? null;
}

/**
 * Filters Completed entries FIRST (search & tag match individual seasons),
 * THEN groups 2+ matching TV/ONA seasons belonging to the same finalized series.
 * - Movies/OVAs/Specials/TV_Shorts are never merged into stacks.
 * - Single seasons and excluded seasons remain normal single items.
 * - Seasons inside a group are ordered chronologically by chain position.
 */
export function groupCompletedEntries<T extends GroupableLibraryEntry>(
  entries: T[],
  seriesMap: Map<number, ClientSeriesInfo>,
  opts: GroupCompletedOptions = {},
): GroupCompletedResult<T> {
  const {
    search = '',
    tagFilter = '',
    typeFilter = 'all',
    sortBy = 'updated',
    excludedIds,
    stackEnabled = true,
  } = opts;

  const q = search.trim().toLowerCase();

  // 1. Filter individual entries FIRST
  const filtered = entries.filter((entry) => {
    if (q) {
      const title = (entry.title || `anime #${entry.anilist_id}`).toLowerCase();
      if (!title.includes(q)) return false;
    }
    if (tagFilter && !(entry.tags ?? []).includes(tagFilter)) return false;
    const series = seriesMap.get(entry.anilist_id);
    const member = series?.members.find((m) => m.anilist_id === entry.anilist_id);
    const format = getEffectiveFormat(entry, member);
    if (!matchesLibraryType(format, typeFilter)) return false;
    return true;
  });

  // 2. Bucket eligible TV/ONA entries by finalized series root ID
  const buckets = new Map<
    number,
    { series: ClientSeriesInfo; items: Array<{ entry: T; position: number }> }
  >();
  const standalone: Array<{
    entry: T;
    seriesRootId: number | null;
    position: number;
  }> = [];

  for (const entry of filtered) {
    const series = seriesMap.get(entry.anilist_id);
    const member = series?.members.find((m) => m.anilist_id === entry.anilist_id);
    const format = getEffectiveFormat(entry, member);
    const isExcluded = Boolean(excludedIds?.has(entry.anilist_id));

    if (!series || !member || !isMainSeasonFormat(format) || isExcluded) {
      standalone.push({
        entry,
        seriesRootId: series?.rootAnilistId ?? null,
        position: member?.position ?? Number.MAX_SAFE_INTEGER,
      });
      continue;
    }

    const bucket = buckets.get(series.rootAnilistId);
    if (bucket) {
      bucket.items.push({ entry, position: member.position });
    } else {
      buckets.set(series.rootAnilistId, {
        series,
        items: [{ entry, position: member.position }],
      });
    }
  }

  // 3. Build groups: 2+ seasons -> stack (or side-by-side group); 1 season -> single
  const groups: LibraryCardGroup<T>[] = [];

  for (const { series, items } of buckets.values()) {
    items.sort((a, b) => {
      if (a.position !== b.position) return a.position - b.position;
      return a.entry.anilist_id - b.entry.anilist_id;
    });

    const ordered = items.map((x) => x.entry);
    const mainMembers = series.members.filter((m) => m.is_main_season);

    if (ordered.length >= 2) {
      groups.push({
        kind: 'stack',
        key: `series-${series.rootAnilistId}`,
        seriesRootId: series.rootAnilistId,
        title: series.title,
        entries: ordered,
        latestUpdatedAt: computeLatestUpdatedAt(ordered),
        averageRating: computeAverageRating(ordered),
        releasedSeasonCount: series.releasedSeasonCount,
        seriesMembers: mainMembers,
      });
    } else {
      const only = ordered[0];
      groups.push({
        kind: 'single',
        key: `entry-${only.anilist_id}`,
        seriesRootId: series.rootAnilistId,
        title: only.title || `Anime #${only.anilist_id}`,
        entries: [only],
        latestUpdatedAt: computeLatestUpdatedAt([only]),
        averageRating: computeAverageRating([only]),
        releasedSeasonCount: series.releasedSeasonCount,
        seriesMembers: mainMembers,
      });
    }
  }

  for (const { entry, seriesRootId } of standalone) {
    groups.push({
      kind: 'single',
      key: `entry-${entry.anilist_id}`,
      seriesRootId,
      title: entry.title || `Anime #${entry.anilist_id}`,
      entries: [entry],
      latestUpdatedAt: computeLatestUpdatedAt([entry]),
      averageRating: computeAverageRating([entry]),
      releasedSeasonCount: 0,
      seriesMembers: [],
    });
  }

  // 4. Sort groups: updated (latest), title (A–Z), or rating (avg of rated seasons; unrated last)
  groups.sort((a, b) => {
    if (sortBy === 'title') {
      const cmp = a.title.localeCompare(b.title);
      if (cmp !== 0) return cmp;
      return a.key.localeCompare(b.key);
    }
    if (sortBy === 'rating') {
      const aHas = a.averageRating !== null;
      const bHas = b.averageRating !== null;
      if (aHas !== bHas) return aHas ? -1 : 1;
      if (a.averageRating !== null && b.averageRating !== null && a.averageRating !== b.averageRating) {
        return b.averageRating - a.averageRating;
      }
      return b.latestUpdatedAt.localeCompare(a.latestUpdatedAt);
    }
    // Default: recently updated (latest updated season in the group)
    if (a.latestUpdatedAt !== b.latestUpdatedAt) {
      return b.latestUpdatedAt.localeCompare(a.latestUpdatedAt);
    }
    return a.title.localeCompare(b.title);
  });

  // When stackEnabled is false, expand each multi-season group into individual single-entry
  // cards while preserving the sorted order so seasons of a series remain side by side.
  const finalGroups: LibraryCardGroup<T>[] = stackEnabled
    ? groups
    : groups.flatMap((g) => {
        if (g.entries.length <= 1) return [g];
        return g.entries.map((entry) => ({
          kind: 'single' as const,
          key: `entry-${entry.anilist_id}`,
          seriesRootId: g.seriesRootId,
          title: entry.title || `Anime #${entry.anilist_id}`,
          entries: [entry],
          latestUpdatedAt: entry.updated_at,
          averageRating:
            typeof entry.rating === 'number' && Number.isFinite(entry.rating) && entry.rating > 0
              ? entry.rating
              : null,
          releasedSeasonCount: g.releasedSeasonCount,
          seriesMembers: g.seriesMembers,
        }));
      });

  const orderedEntries: T[] = [];
  for (const g of finalGroups) {
    for (const e of g.entries) {
      orderedEntries.push(e);
    }
  }

  return {
    groups: finalGroups,
    orderedEntries,
    animeCount: filtered.length,
    cardCount: finalGroups.length,
  };
}
