import { describe, expect, it } from 'vitest';
import { computeLibraryInsights } from '../profileInsights';

describe('computeLibraryInsights', () => {
  it('computes totals, completion %, movies watched, genre % (out of total tracked), release years, episode lengths, and longest completed', () => {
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
        episodes_total: 2,
        duration_minutes: 25,
        genres: ['Action'],
        year: 2023,
        title: 'OVA D',
        image_url: null,
      },
    ]);

    expect(res.totalEntries).toBe(4);
    expect(res.completedCount).toBe(2);
    expect(res.completionPercent).toBe(50);
    expect(res.episodesWatched).toBe(25);
    expect(res.watchTimeMinutes).toBe(24 * 24 + 110);
    expect(res.moviesWatched).toBe(1);

    // Genre % = titles with that genre / total tracked titles (4)
    expect(res.topGenres).toEqual([
      { name: 'Action', count: 3, percent: 75 },
      { name: 'Comedy', count: 1, percent: 25 },
      { name: 'Drama', count: 1, percent: 25 },
    ]);

    expect(res.longestCompleted).toEqual({
      anilistId: 1,
      title: 'Show A',
      episodes: 24,
      totalMinutes: 576,
      imageUrl: null,
    });

    expect(res.releaseYears).toEqual([
      { year: 2025, count: 1 },
      { year: 2024, count: 2 },
      { year: 2023, count: 1 },
    ]);

    expect(res.episodeLengths).toEqual([
      { label: 'Short (< 15m)', count: 1 },
      { label: 'Standard (15–30m)', count: 2 },
      { label: 'Long (> 30m)', count: 1 },
    ]);
  });

  it('handles empty libraries cleanly with null/zero values', () => {
    const res = computeLibraryInsights([]);
    expect(res.totalEntries).toBe(0);
    expect(res.completionPercent).toBe(0);
    expect(res.longestCompleted).toBeNull();
    expect(res.topGenres).toEqual([]);
    expect(res.releaseYears).toEqual([]);
    expect(res.episodeLengths).toEqual([]);
  });
});
