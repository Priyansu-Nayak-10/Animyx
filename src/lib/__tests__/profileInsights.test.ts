import { describe, expect, it } from 'vitest';
import { computeLibraryInsights } from '../profileInsights';

describe('computeLibraryInsights', () => {
  it('computes totals, completion %, movies watched, genre % (out of total tracked), release years, episode lengths (excl. movies + unknown separate), and longest completed', () => {
    const res = computeLibraryInsights([
      {
        anilist_id: 1,
        status: 'completed',
        format: 'TV',
        episodes_total: 24,
        duration_minutes: 24,
        genres: ['Action', 'Drama'],
        year: 2024,
        title: 'Show A',
        image_url: null,
      },
      {
        anilist_id: 2,
        status: 'completed',
        format: 'MOVIE',
        episodes_total: 1,
        duration_minutes: 110,
        genres: ['Action'],
        year: 2024,
        title: 'Movie B',
        image_url: null,
      },
      {
        anilist_id: 3,
        status: 'watching',
        format: 'TV',
        episodes_total: 12,
        duration_minutes: 10,
        genres: ['Comedy'],
        year: 2025,
        title: 'Short C',
        image_url: null,
      },
      {
        anilist_id: 4,
        status: 'plan_to_watch',
        format: 'OVA',
        episodes_total: 1,
        duration_minutes: 25,
        genres: ['Action'],
        year: 2023,
        title: 'OVA D',
        image_url: null,
      },
      {
        anilist_id: 5,
        status: 'completed',
        format: 'TV',
        episodes_total: 64,
        duration_minutes: 24,
        genres: ['Action'],
        year: 2022,
        title: 'Long E',
        image_url: null,
      },
      {
        anilist_id: 6,
        status: 'watching',
        format: 'TV',
        episodes_total: null,
        duration_minutes: 24,
        genres: ['Drama'],
        year: 2025,
        title: 'Unknown F',
        image_url: null,
      },
    ]);

    expect(res.totalEntries).toBe(6);
    expect(res.completedCount).toBe(3);
    expect(res.completionPercent).toBe(50);
    expect(res.episodesWatched).toBe(24 + 1 + 64);
    expect(res.watchTimeMinutes).toBe(24 * 24 + 110 + 64 * 24);
    expect(res.moviesWatched).toBe(1);

    // Genre % = titles with that genre / total tracked titles (6)
    expect(res.topGenres).toEqual([
      { name: 'Action', count: 4, percent: 67 },
      { name: 'Drama', count: 2, percent: 33 },
      { name: 'Comedy', count: 1, percent: 17 },
    ]);

    expect(res.longestCompleted).toEqual({
      anilistId: 5,
      title: 'Long E',
      episodes: 64,
      totalMinutes: 64 * 24,
      imageUrl: null,
    });

    // Ascending order for latest 6 years
    expect(res.releaseYears).toEqual([
      { year: 2022, count: 1 },
      { year: 2023, count: 1 },
      { year: 2024, count: 2 },
      { year: 2025, count: 2 },
    ]);
    expect(res.earlierReleaseYearCount).toBe(0);

    // Excludes Movie B; Unknown F counted separately
    expect(res.episodeLengths).toEqual([
      { label: '1', count: 1 },
      { label: '2–13', count: 1 },
      { label: '14–26', count: 1 },
      { label: '27+', count: 1 },
    ]);
    expect(res.unknownEpisodeLengthCount).toBe(1);
  });

  it('excludes movies from unknownEpisodeLengthCount and handles empty libraries', () => {
    const moviesOnly = computeLibraryInsights([
      {
        anilist_id: 10,
        status: 'plan_to_watch',
        format: 'MOVIE',
        episodes_total: null,
        duration_minutes: null,
        genres: null,
        year: null,
        title: 'Untracked Movie',
        image_url: null,
      },
    ]);
    expect(moviesOnly.episodeLengths).toEqual([]);
    expect(moviesOnly.unknownEpisodeLengthCount).toBe(0);
    expect(moviesOnly.moviesWatched).toBe(0);

    const res = computeLibraryInsights([]);
    expect(res.totalEntries).toBe(0);
    expect(res.completionPercent).toBe(0);
    expect(res.longestCompleted).toBeNull();
    expect(res.topGenres).toEqual([]);
    expect(res.releaseYears).toEqual([]);
    expect(res.earlierReleaseYearCount).toBe(0);
    expect(res.episodeLengths).toEqual([]);
    expect(res.unknownEpisodeLengthCount).toBe(0);
  });

  it('counts older release years in earlierReleaseYearCount when more than 6 years exist', () => {
    const years = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025];
    const rows = years.map((year, idx) => ({
      anilist_id: idx + 1,
      status: 'completed',
      format: 'TV',
      episodes_total: 12,
      duration_minutes: 24,
      genres: ['Action'],
      year,
      title: `Anime ${year}`,
      image_url: null,
    }));

    const res = computeLibraryInsights(rows);
    expect(res.releaseYears).toEqual([
      { year: 2020, count: 1 },
      { year: 2021, count: 1 },
      { year: 2022, count: 1 },
      { year: 2023, count: 1 },
      { year: 2024, count: 1 },
      { year: 2025, count: 1 },
    ]);
    expect(res.earlierReleaseYearCount).toBe(2);
  });

  it('computes topStudiosFromRows when studios are present on library rows', () => {
    const res = computeLibraryInsights([
      {
        anilist_id: 1,
        status: 'completed',
        format: 'TV',
        episodes_total: 12,
        duration_minutes: 24,
        genres: ['Action'],
        studios: ['MAPPA', 'MAPPA'],
        year: 2024,
        title: 'Show 1',
        image_url: null,
      },
      {
        anilist_id: 2,
        status: 'completed',
        format: 'TV',
        episodes_total: 24,
        duration_minutes: 24,
        genres: ['Action'],
        studios: ['MAPPA'],
        year: 2024,
        title: 'Show 2',
        image_url: null,
      },
      {
        anilist_id: 3,
        status: 'watching',
        format: 'TV',
        episodes_total: 12,
        duration_minutes: 24,
        genres: ['Drama'],
        studios: ['ufotable'],
        year: 2025,
        title: 'Show 3',
        image_url: null,
      },
    ]);

    expect(res.topStudiosFromRows).toEqual([
      { name: 'MAPPA', count: 2 },
      { name: 'ufotable', count: 1 },
    ]);
  });
});
