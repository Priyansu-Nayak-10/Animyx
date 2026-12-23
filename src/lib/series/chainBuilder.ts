import {
  CHAIN_BRIDGE_FORMATS,
  MAIN_SEASON_FORMATS,
  MAX_CHAIN_SIZE,
  type BuiltSeriesChain,
  type ChainNodeBrief,
  type ChainNodeWithRelations,
  type SeriesMemberRecord,
} from './types';
import type { FuzzyDate } from '@/lib/anilist/types';

export type FetchChainRelationsBatch = (
  ids: number[],
) => Promise<ChainNodeWithRelations[]>;

export interface BuildSeriesChainsOptions {
  maxChainSize?: number;
  batchSize?: number;
}

export function isMainSeasonFormat(format: string | null | undefined): boolean {
  return Boolean(format && MAIN_SEASON_FORMATS.has(format));
}

export function isBridgeFormat(format: string | null | undefined): boolean {
  return Boolean(format && CHAIN_BRIDGE_FORMATS.has(format));
}

export function isReleasedStatus(rawStatus: string | null | undefined): boolean {
  if (!rawStatus) return false;
  return rawStatus !== 'NOT_YET_RELEASED';
}

export function computeStartDateKey(
  date: FuzzyDate | null | undefined,
  yearFallback: number | null | undefined,
): number | null {
  const year = date?.year ?? yearFallback ?? null;
  if (!year || !Number.isInteger(year) || year <= 0) return null;
  const month = date?.month && date.month >= 1 && date.month <= 12 ? date.month : 13;
  const day = date?.day && date.day >= 1 && date.day <= 31 ? date.day : 32;
  return year * 10_000 + month * 100 + day;
}

function getPreferredTitle(node: ChainNodeBrief): string {
  const english = node.titleEnglish?.trim();
  const romaji = node.titleRomaji?.trim();
  return english || romaji || `Anime #${node.id}`;
}

function compareNodesChronologically(a: ChainNodeBrief, b: ChainNodeBrief): number {
  const ka = computeStartDateKey(a.startDate, a.year) ?? Number.MAX_SAFE_INTEGER;
  const kb = computeStartDateKey(b.startDate, b.year) ?? Number.MAX_SAFE_INTEGER;
  if (ka !== kb) return ka - kb;
  return a.id - b.id;
}

function buildIncompleteChain(
  seedIds: number[],
  status: 'incomplete' | 'oversized' | 'error',
  reason: string,
): BuiltSeriesChain {
  const sortedSeeds = [...new Set(seedIds)].sort((a, b) => a - b);
  return {
    seedIds: sortedSeeds,
    rootAnilistId: sortedSeeds[0],
    title: `Anime #${sortedSeeds[0]}`,
    chainStatus: status,
    hasOngoing: false,
    releasedSeasonCount: 0,
    members: [],
    reason,
  };
}

function finalizeCompleteComponent(
  nodes: ChainNodeBrief[],
  seedIds: number[],
): BuiltSeriesChain {
  const sorted = [...nodes].sort(compareNodesChronologically);
  const mainSeasons = sorted.filter((n) => isMainSeasonFormat(n.format));
  const releasedMainSeasons = mainSeasons.filter((n) => isReleasedStatus(n.rawStatus));

  // Series title rule: earliest released TV/ONA English title (Romaji fallback).
  // If none are released yet, fall back to earliest TV/ONA, then earliest node overall.
  const titleSource = releasedMainSeasons[0] ?? mainSeasons[0] ?? sorted[0];
  // Root ID rule: earliest TV/ONA node (stable across future sequels; updates cleanly if an earlier prequel appears).
  const rootSource = mainSeasons[0] ?? sorted[0];

  const hasOngoing = sorted.some(
    (n) => n.rawStatus === 'RELEASING' || n.rawStatus === 'NOT_YET_RELEASED',
  );

  const members: SeriesMemberRecord[] = sorted.map((node, index) => ({
    anilist_id: node.id,
    title: getPreferredTitle(node),
    format: node.format,
    raw_status: node.rawStatus,
    episodes: node.episodes,
    year: node.startDate?.year ?? node.year ?? null,
    start_date_key: computeStartDateKey(node.startDate, node.year),
    image_url: node.imageUrl,
    position: index,
    is_main_season: isMainSeasonFormat(node.format),
  }));

  return {
    seedIds: [...new Set(seedIds)].sort((a, b) => a - b),
    rootAnilistId: rootSource.id,
    title: getPreferredTitle(titleSource),
    chainStatus: 'complete',
    hasOngoing,
    releasedSeasonCount: releasedMainSeasons.length,
    members,
  };
}

/**
 * Discovers complete PREQUEL/SEQUEL chains for the given seed anime IDs.
 * - Traverses ONLY PREQUEL and SEQUEL links through TV, ONA, MOVIE, OVA, SPECIAL, TV_SHORT.
 * - Never merges spin-offs, remakes, summaries, side stories, or alternative versions.
 * - Stops a chain at maxChainSize (default 30) and marks it 'oversized' with empty members.
 * - Marks any chain with a missing node, omitted relations.edges, or fetch failure as 'incomplete'/'error'.
 */
export async function buildSeriesChains(
  seedIds: number[],
  fetchBatch: FetchChainRelationsBatch,
  opts: BuildSeriesChainsOptions = {},
): Promise<BuiltSeriesChain[]> {
  const maxChainSize = opts.maxChainSize ?? MAX_CHAIN_SIZE;
  const batchSize = Math.max(1, Math.min(50, opts.batchSize ?? 50));
  const cleanSeeds = Array.from(
    new Set(seedIds.filter((id) => Number.isInteger(id) && id > 0)),
  );
  if (cleanSeeds.length === 0) return [];

  const nodeCache = new Map<number, ChainNodeWithRelations>();
  const failedIds = new Set<number>();
  const erroredIds = new Set<number>();
  const fetchedIds = new Set<number>();

  async function ensureFetched(ids: number[]) {
    const pending = Array.from(new Set(ids)).filter((id) => !fetchedIds.has(id));
    for (let i = 0; i < pending.length; i += batchSize) {
      const chunk = pending.slice(i, i + batchSize);
      for (const id of chunk) fetchedIds.add(id);

      let result: ChainNodeWithRelations[];
      try {
        result = await fetchBatch(chunk);
      } catch {
        for (const id of chunk) erroredIds.add(id);
        continue;
      }

      const returnedIds = new Set<number>();
      for (const node of result) {
        returnedIds.add(node.id);
        nodeCache.set(node.id, node);
      }

      for (const id of chunk) {
        if (!returnedIds.has(id)) {
          failedIds.add(id);
        }
      }
    }
  }

  // Expand each seed's connected component via BFS across batched AniList queries.
  const results: BuiltSeriesChain[] = [];
  const assignedToChain = new Set<number>();

  for (const seedId of cleanSeeds) {
    if (assignedToChain.has(seedId)) continue;

    const componentIds = new Set<number>([seedId]);
    const componentNodes = new Map<number, ChainNodeBrief>();
    const frontier = new Set<number>([seedId]);
    let oversized = false;
    let incompleteReason: string | null = null;
    let sawError = false;

    while (frontier.size > 0) {
      const wave = Array.from(frontier);
      frontier.clear();

      await ensureFetched(wave);

      for (const id of wave) {
        if (erroredIds.has(id)) {
          sawError = true;
          incompleteReason = `AniList fetch failed for ${id}`;
          continue;
        }
        if (failedIds.has(id)) {
          incompleteReason = `Missing AniList node ${id}`;
          continue;
        }
        const full = nodeCache.get(id);
        if (!full) {
          incompleteReason = `Unresolved AniList node ${id}`;
          continue;
        }
        if (!full.relationsComplete) {
          incompleteReason = `Incomplete relations response for ${id}`;
          continue;
        }

        componentNodes.set(full.id, full);

        for (const edge of full.edges) {
          const target = edge.node;
          if (!isBridgeFormat(target.format)) continue;

          if (!componentIds.has(target.id)) {
            if (componentIds.size >= maxChainSize) {
              oversized = true;
              break;
            }
            componentIds.add(target.id);
            componentNodes.set(target.id, target);
            frontier.add(target.id);
          }
        }

        if (oversized) break;
      }

      if (oversized) break;
    }

    const componentSeeds = cleanSeeds.filter((id) => componentIds.has(id));
    if (componentSeeds.length === 0) componentSeeds.push(seedId);

    for (const id of componentIds) {
      // Only lock complete or oversized nodes so an unrelated failed batch doesn't poison another seed
      if (!incompleteReason || oversized) {
        assignedToChain.add(id);
      }
    }

    if (oversized) {
      results.push(
        buildIncompleteChain(
          componentSeeds,
          'oversized',
          `Chain exceeds ${maxChainSize} entries`,
        ),
      );
      continue;
    }

    if (incompleteReason) {
      assignedToChain.add(seedId);
      results.push(
        buildIncompleteChain(
          componentSeeds,
          sawError ? 'error' : 'incomplete',
          incompleteReason,
        ),
      );
      continue;
    }

    const finalized = finalizeCompleteComponent(
      Array.from(componentNodes.values()),
      componentSeeds,
    );
    for (const member of finalized.members) {
      assignedToChain.add(member.anilist_id);
    }
    results.push(finalized);
  }

  return results;
}
