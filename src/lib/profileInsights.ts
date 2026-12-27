export interface InsightLibraryRow {
  anilist_id: number;
  status: string;
  format: string | null;
  episodes_total: number | null;
  duration_minutes: number | null;
  genres: string[] | null;
  studios?: string[] | null;
  year: number | null;
  title: string | null;
  image_url: string | null;
}

export interface ComingUpItem {
  anilistId: number;
  title: string;
  imageUrl: string | null;
  kind: 'episode' | 'release' | 'dub';
  label: string;
  sortKey: number;
}

export interface MissingSeriesItem {
  anilistId: number;
  seriesTitle: string;
  title: string;
  format: string | null;
  year: number | null;
  imageUrl: string | null;
}

export interface InsightsComputed {
  totalEntries: number;
  completedCount: number;
  completionPercent: number;
  episodesWatched: number;
  watchTimeMinutes: number;
  moviesWatched: number;
  statusCounts: {
    watching: number;
    plan_to_watch: number;
    completed: number;
  };
  topGenres: Array<{ name: string; count: number; percent: number }>;
  topFormats: Array<{ name: string; count: number }>;
  topStudiosFromRows: Array<{ name: string; count: number }>;
  releaseYears: Array<{ year: number; count: number }>;
  earlierReleaseYearCount: number;
  episodeLengths: Array<{ label: string; count: number }>;
  unknownEpisodeLengthCount: number;
  longestCompleted: {
    anilistId: number;
    title: string;
    episodes: number;
    totalMinutes: number;
    imageUrl: string | null;
  } | null;
}

export function computeLibraryInsights(libRows: InsightLibraryRow[]): InsightsComputed {
  const totalEntries = libRows.length;
  let completedCount = 0;
  let episodesWatched = 0;
  let watchTimeMinutes = 0;
  let moviesWatched = 0;
  const statusCounts = { watching: 0, plan_to_watch: 0, completed: 0 };
  const genreCountsMap: Record<string, number> = {};
  const studioCountsMap: Record<string, number> = {};
  const formatCountsMap: Record<string, number> = {};
  const yearCountsMap: Record<number, number> = {};
  const lengthBuckets = {
    '1': 0,
    '2–13': 0,
    '14–26': 0,
    '27+': 0,
  };
  let unknownEpisodeLengthCount = 0;

  let longestCompleted: InsightsComputed['longestCompleted'] = null;

  for (const r of libRows) {
    if (r.status === 'watching') statusCounts.watching += 1;
    else if (r.status === 'plan_to_watch') statusCounts.plan_to_watch += 1;
    else if (r.status === 'completed') {
      statusCounts.completed += 1;
      completedCount += 1;
      const isMovie = (r.format ?? '').trim().toUpperCase() === 'MOVIE';
      if (isMovie) moviesWatched += 1;

      const completedEps =
        typeof r.episodes_total === 'number' && r.episodes_total > 0 ? r.episodes_total : 0;
      episodesWatched += completedEps;
      const epDuration =
        typeof r.duration_minutes === 'number' && r.duration_minutes > 0
          ? r.duration_minutes
          : 0;
      const totalMins = completedEps * epDuration;
      if (totalMins > 0) {
        watchTimeMinutes += totalMins;
      }

      if (
        completedEps > 0 &&
        (!longestCompleted ||
          completedEps > longestCompleted.episodes ||
          (completedEps === longestCompleted.episodes && totalMins > longestCompleted.totalMinutes))
      ) {
        longestCompleted = {
          anilistId: r.anilist_id,
          title: r.title || `Anime #${r.anilist_id}`,
          episodes: completedEps,
          totalMinutes: totalMins,
          imageUrl: r.image_url ?? null,
        };
      }
    }

    const fmt = r.format || 'Unknown';
    formatCountsMap[fmt] = (formatCountsMap[fmt] || 0) + 1;

    if (typeof r.year === 'number' && r.year >= 1950 && r.year <= 2100) {
      yearCountsMap[r.year] = (yearCountsMap[r.year] || 0) + 1;
    }

    const isMovie = (r.format ?? '').trim().toUpperCase() === 'MOVIE';
    if (!isMovie) {
      if (typeof r.episodes_total === 'number' && r.episodes_total > 0) {
        if (r.episodes_total === 1) lengthBuckets['1'] += 1;
        else if (r.episodes_total <= 13) lengthBuckets['2–13'] += 1;
        else if (r.episodes_total <= 26) lengthBuckets['14–26'] += 1;
        else lengthBuckets['27+'] += 1;
      } else {
        unknownEpisodeLengthCount += 1;
      }
    }

    const seenGenres = new Set<string>();
    for (const g of r.genres ?? []) {
      if (!g || seenGenres.has(g)) continue;
      seenGenres.add(g);
      genreCountsMap[g] = (genreCountsMap[g] || 0) + 1;
    }

    const seenStudios = new Set<string>();
    for (const s of r.studios ?? []) {
      if (!s || seenStudios.has(s)) continue;
      seenStudios.add(s);
      studioCountsMap[s] = (studioCountsMap[s] || 0) + 1;
    }
  }

  const completionPercent =
    totalEntries > 0 ? Math.round((completedCount / totalEntries) * 100) : 0;

  // Genre % = titles with that genre / total tracked titles
  const topGenres = Object.entries(genreCountsMap)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map(([name, count]) => ({
      name,
      count,
      percent: totalEntries > 0 ? Math.round((count / totalEntries) * 100) : 0,
    }));

  const topStudiosFromRows = Object.entries(studioCountsMap)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([name, count]) => ({ name, count }));

  const topFormats = Object.entries(formatCountsMap)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name, count]) => ({ name, count }));

  const sortedYearsDesc = Object.entries(yearCountsMap)
    .map(([y, count]) => ({ year: Number(y), count }))
    .sort((a, b) => b.year - a.year);

  const releaseYears = sortedYearsDesc.slice(0, 6).sort((a, b) => a.year - b.year);
  const earlierReleaseYearCount = sortedYearsDesc
    .slice(6)
    .reduce((sum, y) => sum + y.count, 0);

  const hasKnownEpisodeLengths = Object.values(lengthBuckets).some((count) => count > 0);
  const episodeLengths = hasKnownEpisodeLengths
    ? Object.entries(lengthBuckets).map(([label, count]) => ({ label, count }))
    : [];

  return {
    totalEntries,
    completedCount,
    completionPercent,
    episodesWatched,
    watchTimeMinutes,
    moviesWatched,
    statusCounts,
    topGenres,
    topFormats,
    topStudiosFromRows,
    releaseYears,
    earlierReleaseYearCount,
    episodeLengths,
    unknownEpisodeLengthCount,
    longestCompleted,
  };
}
