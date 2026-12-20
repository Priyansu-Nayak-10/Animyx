import { describe, expect, it, vi } from 'vitest';
import {
  getActiveTelegramMap,
  MAX_ALERT_ATTEMPTS,
  runDailyJob,
  runEpisodesJob,
  sendDedupedTelegramCard,
} from '@/lib/notifications/cronRunner';
import type { Anime } from '@/lib/anilist/types';
import { createMockAdminClient, createMockDb } from './mockSupabase';

function makeAnime(overrides: Partial<Anime> = {}): Anime {
  return {
    id: 101,
    malId: 1010,
    title: 'Test Anime',
    titleRomaji: 'Test Anime',
    image: 'https://img.example/cover.jpg',
    banner: null,
    format: 'TV',
    episodes: 12,
    duration: 24,
    score: 8.5,
    genres: ['Action'],
    status: 'Airing',
    rawStatus: 'RELEASING',
    synopsis: 'Test',
    season: 'SPRING',
    year: 2026,
    studios: [],
    startDate: { year: 2026, month: 4, day: 1 },
    nextEpisode: { episode: 2, airingAt: 1_800_000_000 },
    ...overrides,
  };
}

describe('cronRunner delivery reliability & preferences', () => {
  it('daily job survives an AniList timeout, skips state advance, and still runs sequels/dubs', async () => {
    const db = createMockDb({
      profiles: [{ id: 'u1', notify_new_episode: true, notify_sequel: true, notify_dub: true }],
      telegram_links: [{ user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true }],
      library_entries: [{ user_id: 'u1', anilist_id: 101, status: 'watching', notify_episodes: true, title: 'Test Anime' }],
      anime_watch_state: [
        {
          anilist_id: 101,
          last_status: 'RELEASING',
          next_airing_at: 1_700_000_000,
          next_episode: 1,
          last_notified_episode: 0,
          known_sequel_ids: [],
          sequels_checked_at: '2026-01-01T00:00:00.000Z',
          last_checked_at: '2026-01-01T00:00:00.000Z',
        },
      ],
      dub_watches: [
        {
          id: 1,
          user_id: 'u1',
          anilist_id: 202,
          mal_id: 2020,
          title: 'Dub Anime',
          airing_status: 'Airing',
          initial_dub_status: 'none',
          last_dub_status: 'none',
        },
      ],
    });
    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });

    const res = await runDailyJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockRejectedValue(new Error('AniList timeout')),
      fetchSequelsByIds: vi.fn().mockResolvedValue([
        {
          id: 101,
          sourceTitle: 'Test Anime',
          sequels: [
            {
              id: 303,
              malId: 3030,
              title: 'Test Anime S2',
              format: 'TV',
              rawStatus: 'NOT_YET_RELEASED',
              status: 'Not yet aired',
              image: 'https://img.example/s2.jpg',
              banner: null,
              startDate: null,
            },
          ],
        },
      ]),
      fetchDubStatusMap: vi.fn().mockResolvedValue({ 2020: 'partial' }),
      sendPhoto,
      nowMs: () => 1_700_000_500_000,
    });

    expect(res.skipped).toBeGreaterThanOrEqual(1);
    expect(res.sequelsChecked).toBe(1);
    expect(res.dubsChecked).toBe(1);
    // Sequel + Dub alerts sent, no false finished/episode alerts
    expect(db.alerts.map((a) => a.type).sort()).toEqual(['dub_started', 'next_season']);
    // Baseline for 101 not overwritten by failed fetch
    expect(db.anime_watch_state[0].last_status).toBe('RELEASING');
  });

  it('empty or failed AniList data never triggers new_episode, next_season, or dub alerts', async () => {
    const db = createMockDb({
      profiles: [{ id: 'u1', notify_new_episode: true, notify_sequel: true, notify_dub: true }],
      telegram_links: [{ user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true }],
      library_entries: [{ user_id: 'u1', anilist_id: 101, status: 'watching', notify_episodes: true, title: 'Test Anime' }],
      anime_watch_state: [
        {
          anilist_id: 101,
          last_status: 'RELEASING',
          next_airing_at: 1_800_000_000, // future
          next_episode: 2,
          last_notified_episode: 1,
          known_sequel_ids: [303],
          sequels_checked_at: '2026-01-01T00:00:00.000Z',
          last_checked_at: '2026-01-01T00:00:00.000Z',
        },
      ],
      dub_watches: [
        {
          id: 1,
          user_id: 'u1',
          anilist_id: 202,
          mal_id: 2020,
          title: 'Dub Anime',
          airing_status: 'Airing',
          initial_dub_status: 'none',
          last_dub_status: 'none',
        },
      ],
    });
    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });

    await runEpisodesJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([]),
      sendPhoto,
      nowMs: () => 1_700_000_000_000,
    });
    await runDailyJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([]),
      fetchSequelsByIds: vi.fn().mockRejectedValue(new Error('AniList empty')),
      fetchDubStatusMap: vi.fn().mockResolvedValue(null),
      sendPhoto,
      nowMs: () => 1_700_000_000_000,
    });

    expect(sendPhoto).not.toHaveBeenCalled();
    expect(db.alerts).toHaveLength(0);
    expect(db.anime_watch_state[0].last_notified_episode).toBe(1);
  });

  it('never sends the same event twice, even across two overlapping job runs', async () => {
    const db = createMockDb({
      profiles: [{ id: 'u1', notify_new_episode: true, notify_sequel: true, notify_dub: true }],
      telegram_links: [{ user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true }],
      library_entries: [{ user_id: 'u1', anilist_id: 101, status: 'watching', notify_episodes: true, title: 'Test Anime' }],
      anime_watch_state: [
        {
          anilist_id: 101,
          last_status: 'RELEASING',
          next_airing_at: 1_700_000_000,
          next_episode: 1,
          last_notified_episode: 0,
        },
      ],
    });
    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 15));
      return { ok: true };
    });

    const anime = makeAnime({ nextEpisode: { episode: 2, airingAt: 1_700_600_000 } });
    const [r1, r2] = await Promise.all([
      runEpisodesJob(admin, tgMap, {
        fetchAnimeByIds: vi.fn().mockResolvedValue([anime]),
        sendPhoto,
        nowMs: () => 1_700_000_100_000,
      }),
      runEpisodesJob(admin, tgMap, {
        fetchAnimeByIds: vi.fn().mockResolvedValue([anime]),
        sendPhoto,
        nowMs: () => 1_700_000_100_000,
      }),
    ]);

    expect(r1.sent + r2.sent).toBe(1);
    expect(sendPhoto).toHaveBeenCalledTimes(1);
    expect(db.alerts).toHaveLength(1);
    expect(db.alerts[0].status).toBe('sent');
  });

  it('failed send is not marked sent and respects MAX_ALERT_ATTEMPTS', async () => {
    const db = createMockDb({
      profiles: [{ id: 'u1', notify_new_episode: true, notify_sequel: true, notify_dub: true }],
      telegram_links: [{ user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true }],
    });
    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: false, error: 'Telegram 502' });

    for (let i = 0; i < MAX_ALERT_ATTEMPTS; i += 1) {
      const res = await sendDedupedTelegramCard({
        admin,
        tgMap,
        sendPhoto,
        nowMs: () => 1_700_000_000_000 + i * 300_000,
        staleClaimMs: 120_000,
        userId: 'u1',
        type: 'new_episode',
        anilistId: 101,
        title: 'Test',
        dedupeKey: 'ep-1',
        plainMessage: 'Ep 1 out',
        htmlCaption: '<b>Ep 1 out</b>',
      });
      expect(res.sent).toBe(false);
    }

    expect(db.alerts[0].status).toBe('failed');
    expect(db.alerts[0].attempts).toBe(MAX_ALERT_ATTEMPTS);

    const fourth = await sendDedupedTelegramCard({
      admin,
      tgMap,
      sendPhoto,
      nowMs: () => 1_700_001_500_000,
      staleClaimMs: 120_000,
      userId: 'u1',
      type: 'new_episode',
      anilistId: 101,
      title: 'Test',
      dedupeKey: 'ep-1',
      plainMessage: 'Ep 1 out',
      htmlCaption: '<b>Ep 1 out</b>',
    });
    expect(fourth).toEqual({ sent: false, terminal: true, reason: 'max_attempts' });
    expect(db.alerts[0].status).toBe('expired');
  });

  it('respects notification preferences per type, stops on unlink, and cascades on account delete', async () => {
    const db = createMockDb({
      profiles: [{ id: 'u1', notify_new_episode: false, notify_sequel: true, notify_dub: false }],
      telegram_links: [{ user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true }],
      library_entries: [{ user_id: 'u1', anilist_id: 101, status: 'watching', notify_episodes: true }],
      release_follows: [{ user_id: 'u1', anilist_id: 404 }],
      user_sequel_watches: [{ user_id: 'u1', source_anilist_id: 101, sequel_anilist_id: 303 }],
      dub_watches: [{ user_id: 'u1', anilist_id: 202, mal_id: 2020 }],
    });
    const admin = createMockAdminClient(db);
    const tgMap = await getActiveTelegramMap(admin as never);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });

    const epRes = await sendDedupedTelegramCard({
      admin: admin as never,
      tgMap,
      sendPhoto,
      nowMs: () => 1_700_000_000_000,
      staleClaimMs: 120_000,
      userId: 'u1',
      type: 'new_episode',
      anilistId: 101,
      title: 'Test',
      dedupeKey: 'ep-1',
      plainMessage: 'Ep 1',
      htmlCaption: 'Ep 1',
    });
    const dubRes = await sendDedupedTelegramCard({
      admin: admin as never,
      tgMap,
      sendPhoto,
      nowMs: () => 1_700_000_000_000,
      staleClaimMs: 120_000,
      userId: 'u1',
      type: 'dub_started',
      anilistId: 202,
      title: 'Dub',
      dedupeKey: 'dub-1',
      plainMessage: 'Dub',
      htmlCaption: 'Dub',
    });
    const seqRes = await sendDedupedTelegramCard({
      admin: admin as never,
      tgMap,
      sendPhoto,
      nowMs: () => 1_700_000_000_000,
      staleClaimMs: 120_000,
      userId: 'u1',
      type: 'next_season',
      anilistId: 303,
      title: 'Seq',
      dedupeKey: 'seq-1',
      plainMessage: 'Seq',
      htmlCaption: 'Seq',
    });

    expect(epRes.reason).toBe('opted_out');
    expect(dubRes.reason).toBe('opted_out');
    expect(seqRes.sent).toBe(true);

    // Unlink stops alerts immediately
    db.telegram_links[0].chat_id = null;
    const tgMapAfterUnlink = await getActiveTelegramMap(admin as never);
    expect(tgMapAfterUnlink.size).toBe(0);

    // Account deletion removes all related rows
    await admin.auth.admin.deleteUser('u1');
    expect(db.profiles).toHaveLength(0);
    expect(db.telegram_links).toHaveLength(0);
    expect(db.library_entries).toHaveLength(0);
    expect(db.release_follows).toHaveLength(0);
    expect(db.user_sequel_watches).toHaveLength(0);
    expect(db.dub_watches).toHaveLength(0);
    expect(db.alerts).toHaveLength(0);
  });
});
