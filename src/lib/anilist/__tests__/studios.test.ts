import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  fetchSingleEntityWorksPage,
  isUpcomingWork,
  matchesCreatorFilter,
  mergeEntityWorks,
  sortEntityWorks,
  toEntityWorkItem,
  type EntityWorkItem,
} from '../studios';
import { getAnimeSynopsis } from '@/lib/utils';
import { readCachedEntityWorks } from '../entityWorksCache';

const { mockAnilistQuery } = vi.hoisted(() => ({
  mockAnilistQuery: vi.fn(),
}));

vi.mock('../client', () => ({
  anilistQuery: mockAnilistQuery,
}));

describe('studios & creators helpers', () => {
  beforeEach(() => {
    mockAnilistQuery.mockReset();
  });

  it('classifies creator occupations accurately', () => {
    expect(matchesCreatorFilter(['Voice Actor'], 'voice')).toBe(true);
    expect(matchesCreatorFilter(['Seiyuu', 'Singer'], 'voice')).toBe(true);
    expect(matchesCreatorFilter(['Director'], 'voice')).toBe(false);

    expect(matchesCreatorFilter(['Mangaka'], 'manga')).toBe(true);
    expect(matchesCreatorFilter(['Original Creator'], 'manga')).toBe(true);
    expect(matchesCreatorFilter(['Voice Actress'], 'manga')).toBe(false);

    expect(matchesCreatorFilter(['Director', 'Storyboard'], 'director')).toBe(true);
    expect(matchesCreatorFilter(['Voice Actor'], 'all')).toBe(true);
  });

  it('merges duplicate anime entries while keeping every character name and filtering non-anime/adult', () => {
    const merged = mergeEntityWorks([
      {
        media: {
          id: 16498,
          type: 'ANIME',
          isAdult: false,
          title: { english: 'Attack on Titan' },
          format: 'TV',
          seasonYear: 2013,
          averageScore: 85,
          popularity: 500000,
        },
        characterNames: ['Levi Ackerman'],
      },
      {
        media: {
          id: 16498,
          type: 'ANIME',
          isAdult: false,
          title: { english: 'Attack on Titan' },
          format: 'TV',
          seasonYear: 2013,
          averageScore: 85,
          popularity: 500000,
        },
        characterNames: ['Levi Ackerman', 'Kenny (Young)'],
      },
      {
        media: {
          id: 999,
          type: 'MANGA',
          isAdult: false,
          title: { english: 'Some Manga' },
        },
        characterNames: [],
      },
      {
        media: {
          id: 888,
          type: 'ANIME',
          isAdult: true,
          title: { english: 'Adult Entry' },
        },
      },
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe(16498);
    expect(merged[0].characterNames).toEqual(['Levi Ackerman', 'Kenny (Young)']);
  });

  it('fetches characterMedia for voice actors and staffMedia for directors', async () => {
    mockAnilistQuery.mockResolvedValueOnce({
      Staff: {
        characterMedia: {
          pageInfo: { hasNextPage: false, total: 1 },
          edges: [
            {
              characters: [{ name: { full: 'Satoru Gojo' } }],
              node: {
                id: 113415,
                type: 'ANIME',
                isAdult: false,
                title: { english: 'JUJUTSU KAISEN' },
                format: 'TV',
                seasonYear: 2020,
                averageScore: 86,
                popularity: 600000,
              },
            },
          ],
        },
      },
    });

    const vaRes = await fetchSingleEntityWorksPage({
      source: 'character',
      id: 95119,
      page: 1,
    });
    expect(mockAnilistQuery).toHaveBeenCalledWith(
      'StaffCharacterMedia',
      expect.any(String),
      { id: 95119, page: 1, perPage: 50 },
      expect.any(Number),
      { retries: 0 },
    );
    expect(vaRes.works[0].characterNames).toEqual(['Satoru Gojo']);
    expect(vaRes.hasNextPage).toBe(false);

    mockAnilistQuery.mockResolvedValueOnce({
      Staff: {
        staffMedia: {
          pageInfo: { hasNextPage: false, total: 1 },
          nodes: [
            {
              id: 21519,
              type: 'ANIME',
              isAdult: false,
              title: { english: 'Your Name.' },
              format: 'MOVIE',
              seasonYear: 2016,
              averageScore: 88,
              popularity: 700000,
            },
          ],
        },
      },
    });

    const dirRes = await fetchSingleEntityWorksPage({
      source: 'staff',
      id: 96117,
      page: 1,
    });
    expect(mockAnilistQuery).toHaveBeenLastCalledWith(
      'StaffProductionMedia',
      expect.any(String),
      { id: 96117, page: 1, perPage: 50 },
      expect.any(Number),
      { retries: 0 },
    );
    expect(dirRes.works[0].title).toBe('Your Name.');
  });

  it('sorts Newest, Top rated, and Popular across the full list and flags Upcoming', () => {
    const base = (
      overrides: Partial<EntityWorkItem> & { id: number; title: string },
    ): EntityWorkItem => ({
      malId: null,
      titleRomaji: overrides.title,
      image: '',
      banner: null,
      synopsis: '',
      score: null,
      format: 'TV',
      episodes: 12,
      duration: 24,
      status: 'Finished',
      rawStatus: 'FINISHED',
      season: null,
      year: 2020,
      startDate: { year: 2020, month: 1, day: 1 },
      genres: [],
      studios: [],
      nextEpisode: null,
      popularity: 1000,
      characterNames: [],
      ...overrides,
    });

    const upcoming = base({
      id: 1,
      title: 'Future Anime',
      status: 'Not yet aired',
      rawStatus: 'NOT_YET_RELEASED',
      year: null,
      startDate: { year: null, month: null, day: null },
      score: null,
      popularity: 500,
    });
    const recent = base({
      id: 2,
      title: 'Recent 2026',
      year: 2026,
      startDate: { year: 2026, month: 4, day: 1 },
      score: 7.9,
      popularity: 12000,
    });
    const classicTop = base({
      id: 3,
      title: 'Classic Top',
      year: 2011,
      startDate: { year: 2011, month: 4, day: 6 },
      score: 9.1,
      popularity: 900000,
    });

    expect(isUpcomingWork(upcoming)).toBe(true);
    expect(isUpcomingWork(recent)).toBe(false);

    expect(sortEntityWorks([classicTop, recent, upcoming], 'new').map((w) => w.id)).toEqual([
      1, 2, 3,
    ]);
    expect(sortEntityWorks([upcoming, recent, classicTop], 'top').map((w) => w.id)).toEqual([
      3, 2, 1,
    ]);
    expect(
      sortEntityWorks([upcoming, recent, classicTop], 'popular').map((w) => w.id),
    ).toEqual([3, 2, 1]);
  });

  it('strips HTML from work descriptions into clean plain text and uses fallback when missing', async () => {
    const withHtml = toEntityWorkItem({
      id: 1,
      title: { english: 'Test Show' },
      description: '<p>A hero rises.<br><i>Season 1</i></p>',
      format: 'TV',
      seasonYear: 2025,
      genres: ['Action'],
    });
    expect(withHtml.synopsis).toBe('A hero rises. Season 1');
    expect(getAnimeSynopsis(withHtml)).toBe('A hero rises. Season 1');

    const emptyDesc = toEntityWorkItem({
      id: 2,
      title: { english: 'No Desc Show' },
      description: null,
      format: 'MOVIE',
      seasonYear: 2026,
      genres: ['Drama'],
    });
    expect(emptyDesc.synopsis).toBe('');
    expect(getAnimeSynopsis(emptyDesc)).toBe('No synopsis available.');

    // Existing finished cache without synopses stays visible while marked stale for background backfill
    const fakeAdmin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  entity_type: 'studio',
                  entity_id: 11,
                  works: [emptyDesc],
                  total_works: 1,
                  is_finished: true,
                  is_complete_list: true,
                  works_updated_at: '2026-12-23T00:00:00.000Z',
                },
                error: null,
              }),
            }),
          }),
        }),
      }),
    } as never;

    const cached = await readCachedEntityWorks('studios', 11, { admin: fakeAdmin });
    expect(cached?.works).toHaveLength(1);
    expect(cached?.isFinished).toBe(true);
    expect(cached?.isStale).toBe(true);
    expect(cached?.hasMoreToLoad).toBe(true);
  });
});
