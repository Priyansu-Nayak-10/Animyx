import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { InsightsDashboardData } from '@/lib/actions/profile';
import { InsightsClient } from '../InsightsClient';

const SAMPLE_DATA: InsightsDashboardData = {
  totalEntries: 10,
  completedCount: 8,
  completionPercent: 80,
  episodesWatched: 120,
  watchTimeMinutes: 2880,
  moviesWatched: 2,
  statusCounts: { watching: 1, plan_to_watch: 1, completed: 8 },
  topGenres: [
    { name: 'Action', count: 8, percent: 80 },
    { name: 'Drama', count: 5, percent: 50 },
    { name: 'Comedy', count: 3, percent: 30 },
  ],
  topFormats: [
    { name: 'TV', count: 8 },
    { name: 'MOVIE', count: 2 },
  ],
  topStudiosFromRows: [],
  topStudios: [
    { name: 'MAPPA', count: 4 },
    { name: 'ufotable', count: 2 },
  ],
  releaseYears: [{ year: 2025, count: 4 }],
  earlierReleaseYearCount: 6,
  episodeLengths: [
    { label: '1', count: 1 },
    { label: '2–13', count: 4 },
    { label: '14–26', count: 2 },
    { label: '27+', count: 1 },
  ],
  unknownEpisodeLengthCount: 1,
  longestCompleted: {
    anilistId: 1,
    title: 'Long Show',
    episodes: 50,
    totalMinutes: 1200,
    imageUrl: null,
  },
  comingUp: [
    { anilistId: 101, title: 'Show A', imageUrl: null, kind: 'episode', label: 'Ep 1 · Jan 1', sortKey: 1 },
    { anilistId: 102, title: 'Show B', imageUrl: null, kind: 'episode', label: 'Ep 2 · Jan 2', sortKey: 2 },
    { anilistId: 103, title: 'Show C', imageUrl: null, kind: 'episode', label: 'Ep 3 · Jan 3', sortKey: 3 },
    { anilistId: 104, title: 'Show D', imageUrl: null, kind: 'episode', label: 'Ep 4 · Jan 4', sortKey: 4 },
    { anilistId: 105, title: 'Show E', imageUrl: null, kind: 'release', label: 'Premieres 2027-01-05', sortKey: 5 },
    { anilistId: 106, title: 'Show F', imageUrl: null, kind: 'dub', label: 'Waiting for dub', sortKey: 6 },
    { anilistId: 107, title: 'Show G', imageUrl: null, kind: 'dub', label: 'Waiting for dub', sortKey: 7 },
  ],
  waitingForDubCount: 3,
  missingFromSeries: [
    {
      anilistId: 99,
      seriesTitle: 'Attack on Titan',
      title: 'Attack on Titan',
      format: 'MOVIE',
      year: 2014,
      imageUrl: null,
    },
  ],
};

describe('InsightsClient SSR', () => {
  it('server-renders charts without window/document, including single release year & Earlier', () => {
    expect(typeof window).toBe('undefined');
    const html = renderToString(React.createElement(InsightsClient, { data: SAMPLE_DATA })).replace(
      /<!-- -->/g,
      '',
    );
    expect(html).toContain('80%');
    expect(html).toContain('8 of 10 completed');
    expect(html).toContain('2 left · 1 watching · 1 planned');
    expect(html).not.toContain('8/10');
    expect(html).toContain('Watching + Plan to Watch + Completed');
    expect(html).toContain('≈ 2 days');
    expect(html).toContain('Waiting for dub');
    expect(html).toContain('Show G');
    expect(html).toContain('href="/studios/mappa"');
    expect(html).toContain('Earlier: 6 titles');
    expect(html).toContain('Unknown episode count: 1 title');
    expect(html).toContain('MAPPA');
    expect(html).toContain('67%');
  });

  it('uses bars when fewer than 3 genres and renders empty states cleanly', () => {
    const emptyHtml = renderToString(
      React.createElement(InsightsClient, {
        data: {
          ...SAMPLE_DATA,
          totalEntries: 2,
          completedCount: 0,
          completionPercent: 0,
          topGenres: [{ name: 'Action', count: 2, percent: 100 }],
          topFormats: [],
          topStudios: [],
          releaseYears: [],
          earlierReleaseYearCount: 0,
          episodeLengths: [],
          unknownEpisodeLengthCount: 0,
          longestCompleted: null,
          comingUp: [],
          waitingForDubCount: 0,
          missingFromSeries: [],
        },
      }),
    );
    expect(emptyHtml).not.toContain('RADAR');
    expect(emptyHtml).toContain('No anime formats recorded yet.');
    expect(emptyHtml).toContain('No release year data recorded yet.');
  });
});
