import { describe, expect, it, vi } from 'vitest';
import {
  getActiveTelegramMap,
  MAX_ALERT_ATTEMPTS,
  retryPendingAlerts,
  runDailyJob,
  runDubsJob,
  runEpisodesJob,
  runSequelsJob,
  sendDedupedTelegramCard,
} from '@/lib/notifications/cronRunner';
import { runDigestJob } from '@/lib/notifications/digest';
import { runPtwMonthlyReminder } from '@/lib/notifications/ptwReminder';
import type { AiringScheduleEntry, Anime } from '@/lib/anilist/types';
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
  it('daily job survives an AniList timeout and skips state advance, while sequels/dubs jobs run independently', async () => {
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

    const dailyRes = await runDailyJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockRejectedValue(new Error('AniList timeout')),
      sendPhoto,
      nowMs: () => 1_700_000_500_000,
    });

    expect(dailyRes.skipped).toBeGreaterThanOrEqual(1);
    expect(db.alerts).toHaveLength(0);
    // Baseline for 101 not overwritten by failed fetch
    expect(db.anime_watch_state[0].last_status).toBe('RELEASING');

    const seqRes = await runSequelsJob(admin, tgMap, {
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
      sendPhoto,
      nowMs: () => 1_700_000_500_000,
    });
    expect(seqRes.sequelsChecked).toBe(1);

    const dubRes = await runDubsJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([]),
      fetchDubStatusMap: vi.fn().mockResolvedValue({ 2020: 'partial' }),
      sendPhoto,
      nowMs: () => 1_700_000_500_000,
    });
    expect(dubRes.dubsChecked).toBe(1);
    expect(db.alerts.map((a) => a.type).sort()).toEqual(['dub_started', 'next_season']);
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

  it('F3: release_day does not duplicate between episodes and daily jobs and honors legacy dedupe keys', async () => {
    const nowMs = Date.parse('2026-12-24T10:00:00.000Z');
    const db = createMockDb({
      profiles: [{ id: 'u1', notify_new_episode: true, notify_sequel: true, notify_dub: true }],
      telegram_links: [{ user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true }],
      release_follows: [
        {
          id: 1,
          user_id: 'u1',
          anilist_id: 501,
          title: 'Premiere Show',
          start_date: '2026-12-24',
          sent_day_before: true,
          sent_release_day: false,
        },
        {
          id: 2,
          user_id: 'u1',
          anilist_id: 502,
          title: 'Legacy Alerted Show',
          start_date: '2026-12-24',
          sent_day_before: true,
          sent_release_day: false,
        },
      ],
      anime_watch_state: [
        {
          anilist_id: 501,
          last_status: 'NOT_YET_RELEASED',
          start_date: '2026-12-24',
          last_checked_at: '2026-12-23T06:00:00.000Z',
        },
      ],
      alerts: [
        {
          id: 99,
          user_id: 'u1',
          type: 'release_day',
          anilist_id: 502,
          dedupe_key: 'release-day-2026-12-24',
          status: 'sent',
        },
      ],
    });
    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });

    const airingAnime = makeAnime({
      id: 501,
      title: 'Premiere Show',
      rawStatus: 'RELEASING',
      status: 'Airing',
      startDate: { year: 2026, month: 12, day: 24 },
      nextEpisode: { episode: 1, airingAt: Math.floor(nowMs / 1000) + 3600 },
    });

    await runEpisodesJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([airingAnime]),
      sendPhoto,
      nowMs: () => nowMs,
    });
    await runDailyJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([airingAnime]),
      fetchSequelsByIds: vi.fn().mockResolvedValue([]),
      fetchDubStatusMap: vi.fn().mockResolvedValue({}),
      sendPhoto,
      nowMs: () => nowMs + 60_000,
    });

    // Only 1 alert sent for 501 (not 2), and 0 for 502 (legacy dedupe key matched)
    expect(sendPhoto).toHaveBeenCalledTimes(1);
    expect(db.alerts.filter((a) => a.anilist_id === 501 && a.type === 'release_day')).toHaveLength(1);
    expect(db.alerts.filter((a) => a.anilist_id === 502)).toHaveLength(1);
  });

  it('F4: weekly digest covers 7 days and concurrent runs never send duplicate digests', async () => {
    // 2026-12-21 is a Monday; 09:00 UTC
    const monday9amMs = Date.parse('2026-12-21T09:00:00.000Z');
    const wednesdayUnix = Math.floor(Date.parse('2026-12-23T18:00:00.000Z') / 1000);

    const db = createMockDb({
      profiles: [
        {
          id: 'u1',
          timezone: 'UTC',
          digest_frequency: 'weekly',
          last_digest_sent_at: null,
        },
      ],
      telegram_links: [{ user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true }],
      library_entries: [{ user_id: 'u1', anilist_id: 701, status: 'watching', notify_episodes: true }],
    });
    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendAlert = vi.fn().mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 15));
      return { ok: true };
    });

    const scheduleEntries: AiringScheduleEntry[] = [
      {
        id: 1,
        episode: 4,
        airingAt: wednesdayUnix,
        media: makeAnime({
          id: 701,
          malId: 7010,
          title: 'Wednesday Show',
          image: 'https://img.example/701.jpg',
        }),
      },
    ];

    const [d1, d2] = await Promise.all([
      runDigestJob(admin, tgMap, {
        nowMs: () => monday9amMs,
        sendAlert,
        scheduleEntries,
      }),
      runDigestJob(admin, tgMap, {
        nowMs: () => monday9amMs,
        sendAlert,
        scheduleEntries,
      }),
    ]);

    expect(d1.sent + d2.sent).toBe(1);
    expect(sendAlert).toHaveBeenCalledTimes(1);
    expect(sendAlert.mock.calls[0][0].htmlMessage).toContain('Wednesday Show');
  });

  it('F5: quiet-hours deferred release_day alert extends expires_at and delivers after quiet hours', async () => {
    // 2026-12-24 06:00 UTC = 2026-12-23 22:00 America/Los_Angeles (quiet hours 22 -> 08)
    // quietEndUtc will be 2026-12-24T16:00:00.000Z, which is AFTER 2026-12-24T00:00:00.000Z
    const duringQuietMs = Date.parse('2026-12-24T06:00:00.000Z');
    const afterQuietMs = Date.parse('2026-12-24T16:05:00.000Z');

    const db = createMockDb({
      profiles: [
        {
          id: 'u1',
          timezone: 'America/Los_Angeles',
          quiet_start_hour: 22,
          quiet_end_hour: 8,
          notify_new_episode: true,
          notify_sequel: true,
          notify_dub: true,
        },
      ],
      telegram_links: [{ user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true }],
    });
    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });

    const deferred = await sendDedupedTelegramCard({
      admin,
      tgMap,
      sendPhoto,
      nowMs: () => duringQuietMs,
      staleClaimMs: 120_000,
      userId: 'u1',
      type: 'release_day',
      anilistId: 801,
      title: 'Pacific Premiere',
      dedupeKey: 'released-801',
      plainMessage: 'Premieres today!',
      htmlCaption: '<b>Premieres today!</b>',
      expiresAt: '2026-12-25T00:00:00.000Z',
    });

    expect(deferred.reason).toBe('quiet_deferred');
    expect(db.alerts).toHaveLength(1);
    expect(Date.parse(db.alerts[0].expires_at as string)).toBeGreaterThan(
      Date.parse(db.alerts[0].deliver_after as string),
    );

    const retried = await retryPendingAlerts({
      admin,
      tgMap,
      sendPhoto,
      nowMs: () => afterQuietMs,
      staleClaimMs: 120_000,
      deadlineMs: afterQuietMs + 30_000,
    });

    expect(retried.sent).toBe(1);
    expect(sendPhoto).toHaveBeenCalledTimes(1);
    expect(db.alerts[0].status).toBe('sent');
  });

  it('rechecks tracked RELEASING anime with missing/stuck next_airing_at, caps rechecks, and skips FINISHED', async () => {
    const nowMs = Date.parse('2026-12-25T12:00:00.000Z');
    const oldChecked = '2026-12-25T06:00:00.000Z';
    const recentChecked = '2026-12-25T11:30:00.000Z';

    const db = createMockDb({
      profiles: [{ id: 'u1', notify_new_episode: true, notify_sequel: true, notify_dub: true }],
      telegram_links: [{ user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true }],
      library_entries: [
        { user_id: 'u1', anilist_id: 1, status: 'watching', notify_episodes: true, title: 'Null Next' },
        { user_id: 'u1', anilist_id: 2, status: 'watching', notify_episodes: true, title: 'Stuck Past' },
        { user_id: 'u1', anilist_id: 3, status: 'watching', notify_episodes: true, title: 'Finished Show' },
        { user_id: 'u1', anilist_id: 4, status: 'watching', notify_episodes: true, title: 'Recent Cooldown' },
      ],
      anime_watch_state: [
        {
          anilist_id: 1,
          last_status: 'RELEASING',
          next_airing_at: null,
          next_episode: null,
          last_notified_episode: 4,
          last_checked_at: oldChecked,
        },
        {
          anilist_id: 2,
          last_status: 'RELEASING',
          next_airing_at: Math.floor(nowMs / 1000) - 7200,
          next_episode: 5,
          last_notified_episode: 5,
          last_checked_at: '2026-12-25T07:00:00.000Z',
        },
        {
          anilist_id: 3,
          last_status: 'FINISHED',
          next_airing_at: null,
          next_episode: null,
          last_notified_episode: 12,
          last_checked_at: oldChecked,
        },
        {
          anilist_id: 4,
          last_status: 'RELEASING',
          next_airing_at: null,
          next_episode: null,
          last_notified_episode: 2,
          last_checked_at: recentChecked,
        },
      ],
    });

    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });
    const fetchAnimeByIds = vi.fn().mockResolvedValue([
      makeAnime({
        id: 1,
        title: 'Null Next',
        nextEpisode: { episode: 6, airingAt: Math.floor(nowMs / 1000) + 86400 },
      }),
    ]);

    const res = await runEpisodesJob(admin, tgMap, {
      fetchAnimeByIds,
      sendPhoto,
      nowMs: () => nowMs,
      recheckCap: 1,
    });

    expect(res.dueChecked).toBe(0);
    expect(res.rechecked).toBe(1);
    expect(res.recheckCap).toBe(1);
    // Oldest-checked eligible (id 1) was rechecked; id 3 (FINISHED) and id 4 (cooldown) were skipped; id 2 capped
    expect(fetchAnimeByIds).toHaveBeenCalledWith([1]);
    // Ep 5 aired between checks (4 -> 5, next is 6)
    expect(res.sent).toBe(1);
    expect(db.alerts).toHaveLength(1);
    expect(db.alerts[0].dedupe_key).toBe('ep-5');
    expect(db.anime_watch_state[0].next_episode).toBe(6);
  });

  it('sends ONE combined message for multiple missed episodes, records every ep key, and never duplicates', async () => {
    const nowMs = Date.parse('2026-12-25T12:00:00.000Z');
    const db = createMockDb({
      profiles: [{ id: 'u1', notify_new_episode: true, notify_sequel: true, notify_dub: true }],
      telegram_links: [{ user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true }],
      library_entries: [
        { user_id: 'u1', anilist_id: 501, status: 'watching', notify_episodes: true, title: 'Multi Ep Show' },
      ],
      anime_watch_state: [
        {
          anilist_id: 501,
          last_status: 'RELEASING',
          next_airing_at: Math.floor(nowMs / 1000) - 3600,
          next_episode: 4,
          last_notified_episode: 3,
          last_checked_at: '2026-12-25T06:00:00.000Z',
        },
      ],
    });

    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });
    const anime = makeAnime({
      id: 501,
      title: 'Multi Ep Show',
      nextEpisode: { episode: 7, airingAt: Math.floor(nowMs / 1000) + 86400 },
    });

    const first = await runEpisodesJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([anime]),
      sendPhoto,
      nowMs: () => nowMs,
    });

    expect(first.sent).toBe(1);
    expect(sendPhoto).toHaveBeenCalledTimes(1);
    expect(sendPhoto.mock.calls[0][0].caption).toContain('Episodes 4–6 have aired');
    expect(db.alerts.map((a) => a.dedupe_key).sort()).toEqual(['ep-4', 'ep-5', 'ep-6']);
    expect(db.anime_watch_state[0].last_notified_episode).toBe(6);

    // Second run must send nothing
    const second = await runEpisodesJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([anime]),
      sendPhoto,
      nowMs: () => nowMs + 600_000,
    });
    expect(second.sent).toBe(0);
    expect(sendPhoto).toHaveBeenCalledTimes(1);
  });

  it('sets a silent baseline and sends no backlog for a 1,000+ episode anime with no baseline', async () => {
    const nowMs = Date.parse('2026-12-25T12:00:00.000Z');
    const db = createMockDb({
      profiles: [{ id: 'u1', notify_new_episode: true, notify_sequel: true, notify_dub: true }],
      telegram_links: [{ user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true }],
      library_entries: [
        { user_id: 'u1', anilist_id: 21, status: 'watching', notify_episodes: true, title: 'One Piece' },
      ],
      anime_watch_state: [
        {
          anilist_id: 21,
          last_status: 'RELEASING',
          next_airing_at: null,
          next_episode: null,
          last_notified_episode: null,
          last_checked_at: '2026-12-25T06:00:00.000Z',
        },
      ],
    });

    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });
    const onePiece = makeAnime({
      id: 21,
      title: 'One Piece',
      episodes: null,
      nextEpisode: { episode: 1123, airingAt: Math.floor(nowMs / 1000) + 86400 },
    });

    const res = await runEpisodesJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([onePiece]),
      sendPhoto,
      nowMs: () => nowMs,
    });

    expect(res.rechecked).toBe(1);
    expect(res.sent).toBe(0);
    expect(sendPhoto).not.toHaveBeenCalled();
    expect(db.alerts).toHaveLength(0);
    expect(db.anime_watch_state[0].last_notified_episode).toBe(1122);
    expect(db.anime_watch_state[0].next_episode).toBe(1123);
  });

  it('sends one alert when last_notified_episode is null and episode 1 is due now', async () => {
    const nowMs = Date.parse('2026-12-25T12:00:00.000Z');
    const db = createMockDb({
      profiles: [{ id: 'u1', notify_new_episode: true, notify_sequel: true, notify_dub: true }],
      telegram_links: [{ user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true }],
      library_entries: [
        { user_id: 'u1', anilist_id: 701, status: 'watching', notify_episodes: true, title: 'Premiere Show' },
      ],
      anime_watch_state: [
        {
          anilist_id: 701,
          last_status: 'RELEASING',
          next_airing_at: Math.floor(nowMs / 1000) - 60,
          next_episode: 1,
          last_notified_episode: null,
        },
      ],
    });

    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });
    const anime = makeAnime({
      id: 701,
      title: 'Premiere Show',
      nextEpisode: { episode: 2, airingAt: Math.floor(nowMs / 1000) + 7 * 86400 },
    });

    const res = await runEpisodesJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([anime]),
      sendPhoto,
      nowMs: () => nowMs,
    });

    expect(res.sent).toBe(1);
    expect(sendPhoto).toHaveBeenCalledTimes(1);
    expect(db.alerts).toHaveLength(1);
    expect(db.alerts[0].dedupe_key).toBe('ep-1');
    expect(db.anime_watch_state[0].last_notified_episode).toBe(1);
    expect(db.anime_watch_state[0].next_episode).toBe(2);
  });

  it('runSequelsJob and runDubsJob process oldest-checked first and respect timeBudgetMs', async () => {
    const nowMs = Date.parse('2026-12-25T15:30:00.000Z');
    const db = createMockDb({
      profiles: [{ id: 'u1', notify_new_episode: true, notify_sequel: true, notify_dub: true }],
      telegram_links: [{ user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true }],
      library_entries: [
        { user_id: 'u1', anilist_id: 10, status: 'watching', title: 'Older Checked' },
        { user_id: 'u1', anilist_id: 20, status: 'completed', title: 'Newer Checked' },
      ],
      anime_watch_state: [
        {
          anilist_id: 10,
          known_sequel_ids: [],
          sequels_checked_at: '2026-12-20T00:00:00.000Z',
          last_checked_at: '2026-12-20T00:00:00.000Z',
        },
        {
          anilist_id: 20,
          known_sequel_ids: [],
          sequels_checked_at: '2026-12-24T00:00:00.000Z',
          last_checked_at: '2026-12-24T00:00:00.000Z',
        },
      ],
      dub_watches: [
        {
          id: 1,
          user_id: 'u1',
          anilist_id: 301,
          mal_id: 3010,
          title: 'Recent Dub',
          airing_status: 'Airing',
          initial_dub_status: 'none',
          last_dub_status: 'none',
          last_checked_at: '2026-12-24T12:00:00.000Z',
        },
        {
          id: 2,
          user_id: 'u1',
          anilist_id: 302,
          mal_id: 3020,
          title: 'Never Checked Dub',
          airing_status: 'Airing',
          initial_dub_status: 'none',
          last_dub_status: 'none',
          last_checked_at: null,
        },
      ],
    });

    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });

    let seqTick = 0;
    const fetchSequelsByIds = vi.fn().mockResolvedValue([
      { id: 10, sourceTitle: 'Older Checked', sequels: [] },
    ]);
    const seqRes = await runSequelsJob(admin, tgMap, {
      fetchSequelsByIds,
      sendPhoto,
      batchSize: 1,
      nowMs: () => nowMs + (seqTick++) * 1000,
      timeBudgetMs: 2500,
    });
    expect(seqRes.sequelsChecked).toBe(1);
    expect(fetchSequelsByIds).toHaveBeenCalledWith([10]);

    let dubTick = 0;
    const dubRes = await runDubsJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([]),
      fetchDubStatusMap: vi.fn().mockResolvedValue({ 3010: 'none', 3020: 'partial' }),
      sendPhoto,
      nowMs: () => nowMs + (dubTick++) * 1000,
      timeBudgetMs: 4500,
    });
    expect(dubRes.dubsChecked).toBe(1);
    expect(dubRes.sent).toBe(1);
    // Unchecked (id 2, null last_checked_at) was processed before id 1
    expect(db.dub_watches.find((r) => r.id === 2)?.last_checked_at).toBeTruthy();
    expect(db.dub_watches.find((r) => r.id === 1)?.last_checked_at).toBe('2026-12-24T12:00:00.000Z');
  });

  it('skips user_sequel_watches alerts when source anime is no longer watching/completed, without affecting release_follows', async () => {
    const nowMs = Date.parse('2026-12-25T10:00:00.000Z');
    const todayStr = '2026-12-25';
    const tomorrowStr = '2026-12-26';

    const db = createMockDb({
      profiles: [{ id: 'u1', notify_new_episode: true, notify_sequel: true, notify_dub: true }],
      telegram_links: [{ user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true }],
      library_entries: [
        // Source 100 was dropped -> sequel 101 must NOT alert
        { user_id: 'u1', anilist_id: 100, status: 'dropped', title: 'Dropped Source' },
      ],
      user_sequel_watches: [
        {
          id: 1,
          user_id: 'u1',
          source_anilist_id: 100,
          sequel_anilist_id: 101,
          title: 'Sequel Of Dropped',
          start_date: tomorrowStr,
          sent_day_before: false,
          sent_release_day: false,
        },
      ],
      release_follows: [
        {
          id: 2,
          user_id: 'u1',
          anilist_id: 201,
          title: 'Manual Follow',
          start_date: todayStr,
          sent_day_before: false,
          sent_release_day: false,
        },
      ],
    });

    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });

    const epRes = await runEpisodesJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([
        makeAnime({ id: 201, title: 'Manual Follow', rawStatus: 'NOT_YET_RELEASED' }),
      ]),
      sendPhoto,
      nowMs: () => nowMs,
    });

    expect(epRes.sent).toBe(1);
    expect(db.alerts).toHaveLength(1);
    expect(db.alerts[0].anilist_id).toBe(201);
  });

  it('sends ONE message for final episode (episode == episodes_total), says aired, and blocks later FINISHED duplicate', async () => {
    const nowMs = Date.parse('2026-12-25T12:00:00.000Z');
    const db = createMockDb({
      profiles: [
        { id: 'u1', notify_new_episode: true, notify_final_episode: true, notify_sequel: true, notify_dub: true },
        { id: 'u2', notify_new_episode: true, notify_final_episode: true, notify_sequel: true, notify_dub: true },
      ],
      telegram_links: [
        { user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true },
        { user_id: 'u2', chat_id: 'chat-2', bot_env: 'prod', send_enabled: true },
      ],
      library_entries: [
        { user_id: 'u1', anilist_id: 888, status: 'watching', notify_episodes: true, episodes_total: 12, title: 'Final Show' },
        { user_id: 'u2', anilist_id: 888, status: 'plan_to_watch', notify_episodes: false, episodes_total: 12, title: 'Final Show' },
      ],
      anime_watch_state: [
        {
          anilist_id: 888,
          last_status: 'RELEASING',
          next_airing_at: Math.floor(nowMs / 1000) - 60,
          next_episode: 12,
          last_notified_episode: 11,
          episodes_total: 12,
        },
      ],
    });

    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });

    // Episode 12 == episodes_total, AniList still reports FINISHED in the same response
    const finalAnime = makeAnime({
      id: 888,
      title: 'Final Show',
      episodes: 12,
      rawStatus: 'FINISHED',
      status: 'Finished',
      nextEpisode: null,
    });

    const epRes = await runEpisodesJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([finalAnime]),
      sendPhoto,
      nowMs: () => nowMs,
    });

    // u1 (watching) gets 1 combined message; u2 (plan_to_watch) gets 1 finished_airing message
    expect(epRes.sent).toBe(2);
    const u1Calls = sendPhoto.mock.calls.filter((c) => c[0].userId === 'u1');
    expect(u1Calls).toHaveLength(1);
    expect(u1Calls[0][0].caption).toContain('aired');
    expect(u1Calls[0][0].caption).not.toContain('out now');

    // Later daily job sees FINISHED -> must send nothing to u1 or u2
    const dailyRes = await runDailyJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([finalAnime]),
      sendPhoto,
      nowMs: () => nowMs + 3600_000,
    });
    expect(dailyRes.sent).toBe(0);
    expect(sendPhoto).toHaveBeenCalledTimes(2);
  });

  it('running any job twice in a row sends nothing the second time', async () => {
    const jan1NineAm = Date.parse('2027-01-01T09:00:00.000Z');
    const db = createMockDb({
      profiles: [
        {
          id: 'u1',
          timezone: 'UTC',
          digest_frequency: 'daily',
          last_digest_sent_at: null,
          notify_new_episode: true,
          notify_final_episode: true,
          notify_sequel: true,
          notify_dub: true,
          notify_ptw_monthly: true,
          last_ptw_reminder_at: null,
        },
      ],
      telegram_links: [{ user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true }],
      library_entries: [
        { user_id: 'u1', anilist_id: 101, status: 'watching', notify_episodes: true, title: 'Ep Show' },
        { user_id: 'u1', anilist_id: 102, status: 'plan_to_watch', title: 'PTW Show' },
      ],
      anime_watch_state: [
        {
          anilist_id: 101,
          last_status: 'RELEASING',
          next_airing_at: Math.floor(jan1NineAm / 1000) - 60,
          next_episode: 3,
          last_notified_episode: 2,
          known_sequel_ids: [],
          sequels_checked_at: '2026-12-01T00:00:00.000Z',
          last_checked_at: '2026-12-01T00:00:00.000Z',
        },
      ],
      dub_watches: [
        {
          id: 1,
          user_id: 'u1',
          anilist_id: 202,
          mal_id: 2020,
          title: 'Dub Show',
          airing_status: 'Airing',
          initial_dub_status: 'none',
          last_dub_status: 'none',
        },
      ],
    });

    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });
    const sendAlert = vi.fn().mockResolvedValue({ ok: true });

    const epAnime = makeAnime({
      id: 101,
      title: 'Ep Show',
      nextEpisode: { episode: 4, airingAt: Math.floor(jan1NineAm / 1000) + 86400 },
    });
    const ep1 = await runEpisodesJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([epAnime]),
      sendPhoto,
      nowMs: () => jan1NineAm,
    });
    const ep2 = await runEpisodesJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([epAnime]),
      sendPhoto,
      nowMs: () => jan1NineAm + 60_000,
    });
    expect(ep1.sent).toBe(1);
    expect(ep2.sent).toBe(0);

    const seqRel = [
      {
        id: 101,
        sourceTitle: 'Ep Show',
        sequels: [
          {
            id: 303,
            malId: 3030,
            title: 'Ep Show S2',
            format: 'TV',
            rawStatus: 'NOT_YET_RELEASED',
            status: 'Not yet aired',
            image: 'https://img.example/s2.jpg',
            banner: null,
            startDate: null,
          },
        ],
      },
    ];
    const seq1 = await runSequelsJob(admin, tgMap, {
      fetchSequelsByIds: vi.fn().mockResolvedValue(seqRel),
      sendPhoto,
      nowMs: () => jan1NineAm,
    });
    const seq2 = await runSequelsJob(admin, tgMap, {
      fetchSequelsByIds: vi.fn().mockResolvedValue(seqRel),
      sendPhoto,
      nowMs: () => jan1NineAm + 60_000,
    });
    expect(seq1.sent).toBe(1);
    expect(seq2.sent).toBe(0);

    const dub1 = await runDubsJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([]),
      fetchDubStatusMap: vi.fn().mockResolvedValue({ 2020: 'partial' }),
      sendPhoto,
      nowMs: () => jan1NineAm,
    });
    const dub2 = await runDubsJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([]),
      fetchDubStatusMap: vi.fn().mockResolvedValue({ 2020: 'partial' }),
      sendPhoto,
      nowMs: () => jan1NineAm + 60_000,
    });
    expect(dub1.sent).toBe(1);
    expect(dub2.sent).toBe(0);

    const daily1 = await runDailyJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([epAnime]),
      sendPhoto,
      nowMs: () => jan1NineAm,
    });
    const daily2 = await runDailyJob(admin, tgMap, {
      fetchAnimeByIds: vi.fn().mockResolvedValue([epAnime]),
      sendPhoto,
      nowMs: () => jan1NineAm + 60_000,
    });
    expect(daily1.sent).toBe(0);
    expect(daily2.sent).toBe(0);

    const sched: AiringScheduleEntry[] = [
      {
        id: 1,
        episode: 4,
        airingAt: Math.floor((jan1NineAm + 3600_000) / 1000),
        media: makeAnime({
          id: 101,
          title: 'Ep Show',
          nextEpisode: null,
        }),
      },
    ];
    const dig1 = await runDigestJob(admin, tgMap, {
      nowMs: () => jan1NineAm,
      sendAlert,
      scheduleEntries: sched,
    });
    const dig2 = await runDigestJob(admin, tgMap, {
      nowMs: () => jan1NineAm + 60_000,
      sendAlert,
      scheduleEntries: sched,
    });
    expect(dig1.sent).toBe(1);
    expect(dig2.sent).toBe(0);

    const ptw1 = await runPtwMonthlyReminder(admin, tgMap, {
      dryRun: false,
      nowMs: () => jan1NineAm,
      sendAlert,
    });
    const ptw2 = await runPtwMonthlyReminder(admin, tgMap, {
      dryRun: false,
      nowMs: () => jan1NineAm + 60_000,
      sendAlert,
    });
    expect(ptw1.sent).toBe(1);
    expect(ptw2.sent).toBe(0);
  });
});
