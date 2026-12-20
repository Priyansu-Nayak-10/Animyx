import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockAdminClient, createMockDb } from './mockSupabase';

const dbState = { db: createMockDb() };

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => createMockAdminClient(dbState.db),
}));

import {
  getActiveTelegramMap,
  isRecipientEligible,
  retryPendingAlerts,
} from '@/lib/notifications/cronRunner';
import { runDigestJob, shouldSendDigestNow } from '@/lib/notifications/digest';
import { handleTelegramWebhook } from '@/lib/notifications/telegramWebhook';
import { buildAnimeCheckHtml } from '@/lib/notifications/devCommands';
import { readPersistentCache } from '@/lib/anilist/persistentCache';

vi.mock('@/lib/anilist/persistentCache', () => ({
  readPersistentCache: vi.fn(),
  writePersistentCache: vi.fn(),
}));

describe('QA audit regression fixes (F1, F3, F4, F5, F7, weekly digest, SQL checks)', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://animyx.app';
    process.env.TELEGRAM_PROD_BOT_TOKEN = 'prod-token';
    process.env.TELEGRAM_PROD_WEBHOOK_SECRET = 'prod-secret';
    vi.restoreAllMocks();
  });

  it('F1: delivers deferred digest when notify_sequel=false while still skipping normal release_day alerts', async () => {
    const now = Date.UTC(2026, 11, 21, 10, 0, 0);
    const pastDeliverAfter = new Date(now - 60_000).toISOString();

    dbState.db = createMockDb({
      profiles: [
        {
          id: 'u1',
          notify_new_episode: true,
          notify_final_episode: true,
          notify_sequel: false,
          notify_dub: true,
        },
      ],
      telegram_links: [{ user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true }],
      alerts: [
        {
          id: 1,
          user_id: 'u1',
          type: 'release_day',
          anilist_id: 0,
          dedupe_key: 'digest-2026-12-21',
          title: 'Daily Digest',
          message: 'Daily Digest for 2026-12-21',
          status: 'pending',
          attempts: 0,
          deliver_after: pastDeliverAfter,
          payload: { htmlCaption: '<b>Daily Digest</b>' },
          created_at: pastDeliverAfter,
        },
        {
          id: 2,
          user_id: 'u1',
          type: 'release_day',
          anilist_id: 999,
          dedupe_key: 'release-day-2026-12-21',
          title: 'Sequel Show',
          message: 'Sequel Show premieres today!',
          status: 'pending',
          attempts: 0,
          deliver_after: pastDeliverAfter,
          payload: { htmlCaption: '<b>Sequel Show</b>' },
          created_at: pastDeliverAfter,
        },
      ],
    });

    const admin = createMockAdminClient(dbState.db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    expect(isRecipientEligible(tgMap.get('u1'), 'release_day')).toBe(false);

    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });
    const res = await retryPendingAlerts({
      admin,
      tgMap,
      sendPhoto,
      nowMs: () => now,
      staleClaimMs: 120_000,
      deadlineMs: now + 30_000,
    });

    expect(res.sent).toBe(1);
    expect(sendPhoto).toHaveBeenCalledTimes(1);
    expect(dbState.db.alerts[0].status).toBe('sent');
    expect(dbState.db.alerts[1].status).toBe('expired');
  });

  it('F5: processes 5 due retries even with 60 not-yet-due deferred rows in the table', async () => {
    const now = Date.UTC(2026, 11, 21, 10, 0, 0);
    const futureDeliverAfter = new Date(now + 4 * 3600_000).toISOString();
    const olderCreated = new Date(now - 600_000).toISOString();

    const alerts = [
      ...Array.from({ length: 60 }, (_, i) => ({
        id: i + 1,
        user_id: 'u1',
        type: 'new_episode',
        anilist_id: 1000 + i,
        dedupe_key: `ep-future-${i}`,
        title: `Future ${i}`,
        message: 'Future',
        status: 'pending',
        attempts: 0,
        deliver_after: futureDeliverAfter,
        created_at: olderCreated,
      })),
      ...Array.from({ length: 5 }, (_, i) => ({
        id: 200 + i,
        user_id: 'u1',
        type: 'new_episode',
        anilist_id: 2000 + i,
        dedupe_key: `ep-due-${i}`,
        title: `Due ${i}`,
        message: 'Due',
        status: 'failed',
        attempts: 1,
        deliver_after: null,
        created_at: new Date(now - 60_000).toISOString(),
      })),
    ];

    dbState.db = createMockDb({
      profiles: [{ id: 'u1', notify_new_episode: true }],
      telegram_links: [{ user_id: 'u1', chat_id: 'c1', bot_env: 'prod', send_enabled: true }],
      alerts,
    });

    const admin = createMockAdminClient(dbState.db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });

    const res = await retryPendingAlerts({
      admin,
      tgMap,
      sendPhoto,
      nowMs: () => now,
      staleClaimMs: 120_000,
      deadlineMs: now + 30_000,
    });

    expect(res.sent).toBe(5);
    expect(sendPhoto).toHaveBeenCalledTimes(5);
    for (let i = 0; i < 60; i += 1) {
      expect(dbState.db.alerts[i].status).toBe('pending');
      expect(dbState.db.alerts[i].attempts).toBe(0);
    }
  });

  it('F3: allows pg:u:<page> for unlinked chat while rejecting pg:w:<page>', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.mocked(readPersistentCache).mockResolvedValue({
      data: {
        updates: Array.from({ length: 8 }, (_, i) => ({
          id: `u-${i}`,
          animeId: 100 + i,
          title: `Show ${i}`,
          image: null,
          type: 'new',
          headline: 'Episode 1 out',
          sourceLabel: 'AniList',
          updatedAt: 1_700_000_000,
        })),
      },
      updatedAt: '2026-12-20T00:00:00.000Z',
    });

    dbState.db = createMockDb();

    // Unlinked user taps Next on /updates -> succeeds
    await handleTelegramWebhook(
      new Request('https://animyx.app/api/telegram/webhook/prod', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-telegram-bot-api-secret-token': 'prod-secret',
        },
        body: JSON.stringify({
          callback_query: {
            id: 'cq-u',
            data: 'pg:u:2',
            message: { message_id: 1, chat: { id: 999 } },
          },
        }),
      }),
      'prod',
    );
    const editCall = fetchMock.mock.calls.find((c) => String(c[0]).includes('editMessageText'));
    expect(editCall).toBeDefined();

    // Unlinked user taps pg:w:2 -> rejected with Account not linked
    fetchMock.mockClear();
    await handleTelegramWebhook(
      new Request('https://animyx.app/api/telegram/webhook/prod', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-telegram-bot-api-secret-token': 'prod-secret',
        },
        body: JSON.stringify({
          callback_query: {
            id: 'cq-w',
            data: 'pg:w:2',
            message: { message_id: 2, chat: { id: 999 } },
          },
        }),
      }),
      'prod',
    );
    const ansBody = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(ansBody.text).toContain('Account not linked');
  });

  it('F4: batches library_entries query (constant query count for 1 vs 25 users) and isolates per-user errors', async () => {
    const mon9Utc = Date.UTC(2026, 11, 21, 9, 0, 0);
    const scheduleEntries = [
      {
        id: 1,
        episode: 3,
        airingAt: Math.floor((mon9Utc + 3600_000) / 1000),
        media: {
          id: 101,
          malId: 1010,
          title: 'Show 101',
          titleRomaji: 'Show 101',
          image: '',
          banner: null,
          synopsis: '',
          score: null,
          format: 'TV',
          episodes: 12,
          duration: 24,
          status: 'Airing' as const,
          rawStatus: 'RELEASING' as const,
          season: 'FALL',
          year: 2026,
          genres: [],
          studios: [],
          nextEpisode: null,
        },
      },
    ];

    async function runWithUsers(count: number) {
      dbState.db = createMockDb({
        profiles: Array.from({ length: count }, (_, i) => ({
          id: `u${i}`,
          timezone: 'UTC',
          digest_frequency: 'daily',
          last_digest_sent_at: null,
        })),
        telegram_links: Array.from({ length: count }, (_, i) => ({
          user_id: `u${i}`,
          chat_id: `c${i}`,
          bot_env: 'prod',
          send_enabled: true,
        })),
        library_entries: Array.from({ length: count }, (_, i) => ({
          user_id: `u${i}`,
          anilist_id: 101,
          status: 'watching',
        })),
      });
      const baseAdmin = createMockAdminClient(dbState.db);
      let libraryQueries = 0;
      const wrappedAdmin = {
        ...baseAdmin,
        from(table: Parameters<typeof baseAdmin.from>[0]) {
          if (table === 'library_entries') libraryQueries += 1;
          return baseAdmin.from(table);
        },
      };
      const tgMap = await getActiveTelegramMap(wrappedAdmin as never);
      const sendAlert = vi.fn().mockImplementation(async ({ userId }: { userId: string }) => {
        if (userId === 'u0' && count > 1) throw new Error('Simulated per-user error');
        return { ok: true };
      });
      const res = await runDigestJob(wrappedAdmin as never, tgMap, {
        nowMs: () => mon9Utc,
        sendAlert: sendAlert as never,
        scheduleEntries,
      });
      return { libraryQueries, res };
    }

    const one = await runWithUsers(1);
    const twentyFive = await runWithUsers(25);

    expect(one.libraryQueries).toBe(1);
    expect(twentyFive.libraryQueries).toBe(1);
    expect(twentyFive.res.sent).toBe(24);
    expect(twentyFive.res.failed).toBe(1);
  });

  it('checks weekly digest Monday-only, once-per-week, and timezone boundary (Tokyo Mon vs LA Sun)', () => {
    // 2026-12-21T00:00:00Z = Monday 09:00 in Asia/Tokyo, Sunday 16:00 in America/Los_Angeles
    const instant = Date.UTC(2026, 11, 21, 0, 0, 0);
    expect(
      shouldSendDigestNow(instant, {
        id: 'u-tok',
        timezone: 'Asia/Tokyo',
        digest_frequency: 'weekly',
        last_digest_sent_at: null,
      }),
    ).toBe(true);
    expect(
      shouldSendDigestNow(instant, {
        id: 'u-la',
        timezone: 'America/Los_Angeles',
        digest_frequency: 'weekly',
        last_digest_sent_at: null,
      }),
    ).toBe(false);

    // Tuesday 09:00 UTC -> false for weekly
    const tue9Utc = Date.UTC(2026, 11, 22, 9, 0, 0);
    expect(
      shouldSendDigestNow(tue9Utc, {
        id: 'u-utc',
        timezone: 'UTC',
        digest_frequency: 'weekly',
        last_digest_sent_at: null,
      }),
    ).toBe(false);

    // Same week 2 days later (impossible for weekly, also <5d guard)
    const mon9Utc = Date.UTC(2026, 11, 21, 9, 0, 0);
    expect(
      shouldSendDigestNow(mon9Utc, {
        id: 'u-utc',
        timezone: 'UTC',
        digest_frequency: 'weekly',
        last_digest_sent_at: new Date(mon9Utc - 3600_000).toISOString(),
      }),
    ).toBe(false);
  });

  it('F7: escapes % and _ in /animecheck title so it does not match broadly', async () => {
    dbState.db = createMockDb({
      library_entries: [
        { user_id: 'u1', anilist_id: 1, title: 'Naruto', airing_status: 'Finished', episodes_total: 220 },
        { user_id: 'u1', anilist_id: 2, title: 'Mob Psycho 100%', airing_status: 'Finished', episodes_total: 12 },
      ],
    });
    const admin = createMockAdminClient(dbState.db) as never;
    const html = await buildAnimeCheckHtml(admin, '100%');
    expect(html).toContain('Mob Psycho 100%');
    expect(html).not.toContain('Naruto');

    // A single '_' must not match 'Naruto'
    const underscoreHtml = await buildAnimeCheckHtml(admin, '______');
    expect(underscoreHtml).not.toContain('Naruto');
  });

  it('verifies migration CHECK constraints and 0014 per-row notify_final_episode backfill', () => {
    const m0009 = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/migrations/0009_sequel_and_dub_watch.sql'),
      'utf8',
    );
    const m0014 = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/migrations/0014_user_notification_settings.sql'),
      'utf8',
    );
    const m0015 = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/migrations/0015_error_log.sql'),
      'utf8',
    );

    // alerts_type_check contains all types used by code
    for (const t of [
      'new_episode',
      'finished_airing',
      'next_season',
      'release_day_before',
      'release_day',
      'date_confirmed',
      'date_changed',
      'dub_started',
      'dub_complete',
    ]) {
      expect(m0009).toContain(`'${t}'`);
    }

    // cron_job_runs_job_check allows digest and watchdog alongside episodes/daily/all
    for (const j of ['episodes', 'daily', 'all', 'digest', 'watchdog']) {
      expect(m0015).toContain(`'${j}'`);
    }

    // digest_frequency allows off/daily/weekly
    for (const f of ['off', 'daily', 'weekly']) {
      expect(m0014).toContain(`'${f}'`);
    }

    // 0014 backfills notify_final_episode per row from notify_new_episode (not a blanket default)
    expect(m0014).toMatch(/SET\s+notify_final_episode\s*=\s*COALESCE\(\s*notify_new_episode\s*,\s*true\s*\)/i);
  });
});
