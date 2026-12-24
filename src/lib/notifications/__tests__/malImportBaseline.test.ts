import { describe, expect, it, vi } from 'vitest';
import { getActiveTelegramMap, runDailyJob, runEpisodesJob } from '@/lib/notifications/cronRunner';
import { seedWatchBaselineForImportedAnime } from '@/lib/notifications/watchState';
import type { Anime } from '@/lib/anilist/types';
import { createMockAdminClient, createMockDb } from './mockSupabase';

function makeAnime(overrides: Partial<Anime> = {}): Anime {
  return {
    id: 101,
    malId: 1010,
    title: 'Imported Show',
    titleRomaji: 'Imported Show',
    image: 'https://img.example/101.jpg',
    banner: null,
    format: 'TV',
    episodes: 12,
    duration: 24,
    score: 8.1,
    genres: ['Action'],
    status: 'Airing',
    rawStatus: 'RELEASING',
    synopsis: 'Test',
    season: 'WINTER',
    year: 2026,
    studios: [],
    startDate: { year: 2026, month: 1, day: 1 },
    nextEpisode: { episode: 5, airingAt: 1_800_000_000 },
    ...overrides,
  };
}

describe('seedWatchBaselineForImportedAnime', () => {
  it('seeds watching episodes and watching/completed sequels silently without alerting on existing ones', async () => {
    const nowMs = 1_700_000_000_000;
    const watchingAnime = makeAnime({
      id: 101,
      rawStatus: 'RELEASING',
      nextEpisode: { episode: 5, airingAt: 1_800_000_000 },
    });
    const completedAnime = makeAnime({
      id: 202,
      title: 'Completed Show',
      rawStatus: 'FINISHED',
      status: 'Finished',
      nextEpisode: null,
    });

    const db = createMockDb({
      profiles: [{ id: 'u1', notify_new_episode: true, notify_sequel: true, notify_dub: true }],
      telegram_links: [{ user_id: 'u1', chat_id: 'c1', bot_env: 'prod', send_enabled: true }],
      library_entries: [
        { user_id: 'u1', anilist_id: 101, status: 'watching', notify_episodes: true, title: 'Imported Show' },
        { user_id: 'u1', anilist_id: 202, status: 'completed', notify_episodes: true, title: 'Completed Show' },
      ],
    });
    const admin = createMockAdminClient(db) as never;

    const existingSequels = [
      {
        id: 101,
        sourceTitle: 'Imported Show',
        sequels: [],
      },
      {
        id: 202,
        sourceTitle: 'Completed Show',
        sequels: [
          {
            id: 303,
            malId: 3030,
            title: 'Completed Show S2',
            format: 'TV',
            rawStatus: 'NOT_YET_RELEASED',
            status: 'Not yet aired',
            image: null,
            banner: null,
            startDate: null,
          },
        ],
      },
    ];

    const res = await seedWatchBaselineForImportedAnime(
      [
        { anime: watchingAnime, status: 'watching' },
        { anime: completedAnime, status: 'completed' },
      ],
      {
        admin,
        fetchSequelsByIds: vi.fn().mockResolvedValue(existingSequels),
        nowMs: () => nowMs,
      },
    );

    expect(res).toEqual({ watchingSeeded: 1, sequelsSeeded: 2 });
    expect(db.alerts).toHaveLength(0);

    const ws101 = db.anime_watch_state.find((r) => r.anilist_id === 101);
    expect(ws101?.last_notified_episode).toBe(4);
    expect(ws101?.next_episode).toBe(5);

    const ws202 = db.anime_watch_state.find((r) => r.anilist_id === 202);
    expect(ws202?.known_sequel_ids).toEqual([303]);

    // Subsequent cron runs must NOT alert for episode 4 or already-known sequel 303
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });

    await runEpisodesJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([watchingAnime]),
      sendPhoto,
      nowMs: () => nowMs + 60_000,
    });
    await runDailyJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([watchingAnime, completedAnime]),
      fetchSequelsByIds: vi.fn().mockResolvedValue(existingSequels),
      fetchDubStatusMap: vi.fn().mockResolvedValue({}),
      sendPhoto,
      nowMs: () => nowMs + 60_000,
    });

    expect(sendPhoto).not.toHaveBeenCalled();
    expect(db.alerts).toHaveLength(0);
  });
});
