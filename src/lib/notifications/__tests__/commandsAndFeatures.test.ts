import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockAdminClient, createMockDb } from './mockSupabase';

const dbState = { db: createMockDb() };

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => createMockAdminClient(dbState.db),
}));

import { isInQuietHours, quietEndUtc } from '@/lib/notifications/quietHours';
import {
  getActiveTelegramMap,
  retryPendingAlerts,
  sendDedupedTelegramCard,
} from '@/lib/notifications/cronRunner';
import { runDigestJob, shouldSendDigestNow } from '@/lib/notifications/digest';
import {
  buildPaginationRow,
  paginateItems,
} from '@/lib/notifications/userCommands';
import { handleTelegramWebhook } from '@/lib/notifications/telegramWebhook';
import { checkTelegramWebhookRateLimit } from '@/lib/notifications/rateLimit';
import { logNotificationError, pruneOldErrorLogs } from '@/lib/notifications/errorLog';
import { escapeTelegramHtml, splitTelegramHtmlMessage } from '@/lib/notifications/telegram';

function makeWebhookReq(botEnv: 'prod' | 'dev', body: unknown) {
  const secret = botEnv === 'dev' ? 'dev-secret' : 'prod-secret';
  return new Request(`https://animyx.app/api/telegram/webhook/${botEnv}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-telegram-bot-api-secret-token': secret,
    },
    body: JSON.stringify(body),
  });
}

describe('quiet hours, final-episode toggle, digest, dev auth, pagination & error_log', () => {
  beforeEach(() => {
    process.env.TELEGRAM_PROD_BOT_TOKEN = 'prod-token';
    process.env.TELEGRAM_PROD_WEBHOOK_SECRET = 'prod-secret';
    process.env.TELEGRAM_DEV_BOT_TOKEN = 'dev-token';
    process.env.TELEGRAM_DEV_WEBHOOK_SECRET = 'dev-secret';
    process.env.DEV_TELEGRAM_CHAT_ID = 'dev-chat-999';
    process.env.ADMIN_USER_IDS = 'admin-uuid-1';
    vi.restoreAllMocks();
  });

  it('handles normal, overnight, and DST/timezone quiet hours and defers without dropping', async () => {
    // 2026-12-20T20:00:00Z = 2026-12-21T01:30:00+05:30 in Asia/Kolkata (hour=1)
    const istNightMs = Date.UTC(2026, 11, 20, 20, 0, 0);
    expect(isInQuietHours(istNightMs, 'Asia/Kolkata', 23, 7)).toBe(true);
    expect(isInQuietHours(istNightMs, 'Asia/Kolkata', 2, 7)).toBe(false);

    // Normal window 01:00 - 06:00
    expect(isInQuietHours(istNightMs, 'Asia/Kolkata', 1, 6)).toBe(true);
    const endIso = quietEndUtc(istNightMs, 'Asia/Kolkata', 23, 7);
    // 07:00 IST on Dec 21 = 01:30 UTC on Dec 21
    expect(endIso).toBe('2026-12-21T01:30:00.000Z');

    // DST spring-forward edge in America/New_York (2026-03-08 02:00 -> 03:00 EDT)
    const nyBeforeDst = Date.UTC(2026, 2, 8, 6, 30, 0); // 01:30 EST
    expect(isInQuietHours(nyBeforeDst, 'America/New_York', 23, 7)).toBe(true);
    const nyEnd = quietEndUtc(nyBeforeDst, 'America/New_York', 23, 7);
    expect(Date.parse(nyEnd)).toBeGreaterThan(nyBeforeDst);

    // Deferral in sendDedupedTelegramCard keeps row pending & delivers after window
    dbState.db = createMockDb({
      profiles: [
        {
          id: 'u1',
          timezone: 'Asia/Kolkata',
          notify_new_episode: true,
          notify_final_episode: true,
          notify_sequel: true,
          notify_dub: true,
          quiet_start_hour: 23,
          quiet_end_hour: 7,
        },
      ],
      telegram_links: [{ user_id: 'u1', chat_id: 'c1', bot_env: 'prod', send_enabled: true }],
    });
    const admin = createMockAdminClient(dbState.db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });

    const deferred = await sendDedupedTelegramCard({
      admin,
      tgMap,
      sendPhoto,
      nowMs: () => istNightMs,
      staleClaimMs: 120_000,
      userId: 'u1',
      type: 'new_episode',
      anilistId: 101,
      title: 'Test',
      dedupeKey: 'ep-1',
      plainMessage: 'Ep 1',
      htmlCaption: '<b>Ep 1</b>',
    });

    expect(deferred.reason).toBe('quiet_deferred');
    expect(sendPhoto).not.toHaveBeenCalled();
    expect(dbState.db.alerts[0].status).toBe('pending');
    expect(dbState.db.alerts[0].attempts).toBe(0);
    expect(dbState.db.alerts[0].deliver_after).toBe('2026-12-21T01:30:00.000Z');

    // Before deliver_after: skipped
    const before = await retryPendingAlerts({
      admin,
      tgMap,
      sendPhoto,
      nowMs: () => istNightMs + 60_000,
      staleClaimMs: 120_000,
      deadlineMs: istNightMs + 120_000,
    });
    expect(before.sent).toBe(0);

    // After deliver_after: delivered!
    const afterMs = Date.parse('2026-12-21T01:31:00.000Z');
    const after = await retryPendingAlerts({
      admin,
      tgMap,
      sendPhoto,
      nowMs: () => afterMs,
      staleClaimMs: 120_000,
      deadlineMs: afterMs + 60_000,
    });
    expect(after.sent).toBe(1);
    expect(dbState.db.alerts[0].status).toBe('sent');
  });

  it('checks notify_final_episode instead of notify_new_episode for finished_airing', async () => {
    dbState.db = createMockDb({
      profiles: [
        {
          id: 'u1',
          notify_new_episode: true,
          notify_final_episode: false,
          notify_sequel: true,
          notify_dub: true,
        },
      ],
      telegram_links: [{ user_id: 'u1', chat_id: 'c1', bot_env: 'prod', send_enabled: true }],
    });
    const admin = createMockAdminClient(dbState.db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendPhoto = vi.fn().mockResolvedValue({ ok: true });

    const finRes = await sendDedupedTelegramCard({
      admin,
      tgMap,
      sendPhoto,
      nowMs: () => 1_700_000_000_000,
      staleClaimMs: 120_000,
      userId: 'u1',
      type: 'finished_airing',
      anilistId: 101,
      title: 'Test',
      dedupeKey: 'fin-1',
      plainMessage: 'Finished',
      htmlCaption: 'Finished',
    });
    expect(finRes.reason).toBe('opted_out');
    expect(sendPhoto).not.toHaveBeenCalled();
  });

  it('matches digest local-hour, handles jitter, prevents double send, and skips empty', async () => {
    // 2026-12-21 is Monday. 09:12 IST = 03:42 UTC (simulating 12m GitHub Actions jitter)
    const mon912Ist = Date.UTC(2026, 11, 21, 3, 42, 0);
    expect(
      shouldSendDigestNow(mon912Ist, {
        id: 'u1',
        timezone: 'Asia/Kolkata',
        digest_frequency: 'daily',
        last_digest_sent_at: null,
      }),
    ).toBe(true);
    expect(
      shouldSendDigestNow(mon912Ist, {
        id: 'u1',
        timezone: 'Asia/Kolkata',
        digest_frequency: 'weekly',
        last_digest_sent_at: null,
      }),
    ).toBe(true);
    // Already sent today -> false
    expect(
      shouldSendDigestNow(mon912Ist, {
        id: 'u1',
        timezone: 'Asia/Kolkata',
        digest_frequency: 'daily',
        last_digest_sent_at: new Date(mon912Ist - 10 * 60_000).toISOString(),
      }),
    ).toBe(false);
    // Catch-up at 11:30 IST (before 12 noon) -> true; at 12:00 IST -> false
    const mon1130Ist = Date.UTC(2026, 11, 21, 6, 0, 0);
    const mon1200Ist = Date.UTC(2026, 11, 21, 6, 30, 0);
    expect(
      shouldSendDigestNow(mon1130Ist, {
        id: 'u1',
        timezone: 'Asia/Kolkata',
        digest_frequency: 'daily',
        last_digest_sent_at: null,
      }),
    ).toBe(true);
    expect(
      shouldSendDigestNow(mon1200Ist, {
        id: 'u1',
        timezone: 'Asia/Kolkata',
        digest_frequency: 'daily',
        last_digest_sent_at: null,
      }),
    ).toBe(false);

    dbState.db = createMockDb({
      profiles: [
        {
          id: 'u1',
          timezone: 'Asia/Kolkata',
          digest_frequency: 'daily',
          last_digest_sent_at: null,
        },
        {
          id: 'u2',
          timezone: 'Asia/Kolkata',
          digest_frequency: 'daily',
          last_digest_sent_at: null,
        },
      ],
      telegram_links: [
        { user_id: 'u1', chat_id: 'c1', bot_env: 'prod', send_enabled: true },
        { user_id: 'u2', chat_id: 'c2', bot_env: 'prod', send_enabled: true },
      ],
      library_entries: [
        { user_id: 'u1', anilist_id: 101, status: 'watching', title: 'Airing Show' },
        { user_id: 'u2', anilist_id: 999, status: 'watching', title: 'Not Airing Today' },
      ],
    });
    const admin = createMockAdminClient(dbState.db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendAlert = vi.fn().mockResolvedValue({ ok: true });

    const res = await runDigestJob(admin, tgMap, {
      nowMs: () => mon912Ist,
      sendAlert,
      scheduleEntries: [
        {
          id: 1,
          episode: 4,
          airingAt: Math.floor((mon912Ist + 3600_000) / 1000),
          media: {
            id: 101,
            malId: 1010,
            title: 'Airing Show',
            titleRomaji: 'Airing Show',
            image: '',
            banner: null,
            synopsis: '',
            score: null,
            format: 'TV',
            episodes: 12,
            duration: 24,
            status: 'Airing',
            rawStatus: 'RELEASING',
            season: 'FALL',
            year: 2026,
            genres: [],
            studios: [],
            nextEpisode: null,
          },
        },
      ],
    });

    expect(res.sent).toBe(1);
    expect(res.skipped).toBe(1);
    expect(sendAlert).toHaveBeenCalledTimes(1);
    expect(dbState.db.profiles[0].last_digest_sent_at).not.toBeNull();
  });

  it('enforces dev bot admin check, silent ignore, user bot ignores dev commands, and [TEST] writes nothing', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    dbState.db = createMockDb({
      telegram_links: [
        { user_id: 'admin-uuid-1', chat_id: 'admin-chat-1', bot_env: 'dev', send_enabled: true },
        { user_id: 'user-1', chat_id: 'user-chat-1', bot_env: 'prod', send_enabled: true },
      ],
    });

    // Unauthorized chat on dev bot -> silent ignore (0 fetch calls)
    await handleTelegramWebhook(
      makeWebhookReq('dev', { message: { text: '/status', chat: { id: 77777 } } }),
      'dev',
    );
    expect(fetchMock).not.toHaveBeenCalled();

    // User bot ignores dev command silently
    await handleTelegramWebhook(
      makeWebhookReq('prod', { message: { text: '/jobs', chat: { id: 'user-chat-1' } } }),
      'prod',
    );
    expect(fetchMock).not.toHaveBeenCalled();

    // DEV_TELEGRAM_CHAT_ID can run /testepisode without writing to alerts
    await handleTelegramWebhook(
      makeWebhookReq('dev', { message: { text: '/testepisode', chat: { id: 'dev-chat-999' } } }),
      'dev',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const bodySent = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(bodySent.text).toContain('[TEST]');
    expect(dbState.db.alerts).toHaveLength(0);

    // ADMIN_USER_IDS linked chat can run /stats
    await handleTelegramWebhook(
      makeWebhookReq('dev', { message: { text: '/stats', chat: { id: 'admin-chat-1' } } }),
      'dev',
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('paginates 5 per page with bounds, keeps callback_data < 64 bytes, and splits/escapes HTML', () => {
    const items = Array.from({ length: 12 }, (_, i) => i + 1);
    expect(paginateItems(items, 0)).toEqual({ pageItems: [1, 2, 3, 4, 5], page: 1, totalPages: 3 });
    expect(paginateItems(items, 99)).toEqual({ pageItems: [11, 12], page: 3, totalPages: 3 });

    const row = buildPaginationRow('w', 2, 3);
    for (const btn of row) {
      expect(Buffer.byteLength(btn.callback_data ?? '', 'utf8')).toBeLessThan(64);
    }

    expect(escapeTelegramHtml('<script>&"test"')).toBe('&lt;script&gt;&amp;&quot;test&quot;');
    const huge = Array.from({ length: 300 }, (_, i) => `Line ${i} with extra text`).join('\n');
    expect(huge.length).toBeGreaterThan(4096);
    const chunks = splitTelegramHtmlMessage(huge, 4096);
    expect(chunks.length).toBeGreaterThan(1);
    chunks.forEach((c) => expect(c.length).toBeLessThanOrEqual(4096));
  });

  it('handles idempotent callbacks, DB rate limiting, and error_log redaction & 14-day prune', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    dbState.db = createMockDb({
      profiles: [
        {
          id: 'u1',
          notify_new_episode: true,
          notify_final_episode: true,
          notify_sequel: true,
          notify_dub: true,
        },
      ],
      telegram_links: [{ user_id: 'u1', chat_id: '111', bot_env: 'prod', send_enabled: true }],
      library_entries: [{ id: 1, user_id: 'u1', anilist_id: 555, status: 'watching' }],
    });

    // Tapping "Add to Plan to Watch" from /search when already in library is idempotent (keeps 'watching')
    await handleTelegramWebhook(
      makeWebhookReq('prod', {
        callback_query: {
          id: 'cq-1',
          data: 'p:555',
          message: { message_id: 10, chat: { id: 111 }, text: 'Search results for "Naruto"' },
        },
      }),
      'prod',
    );
    expect(dbState.db.library_entries[0].status).toBe('watching');

    // Rate limit allows up to maxRequests, warns once, then ignores silently
    const admin = createMockAdminClient(dbState.db) as never;
    expect(await checkTelegramWebhookRateLimit(admin, 'prod', 'rl-chat', 60, 2)).toEqual({
      allowed: true,
      shouldWarn: false,
    });
    expect(await checkTelegramWebhookRateLimit(admin, 'prod', 'rl-chat', 60, 2)).toEqual({
      allowed: true,
      shouldWarn: false,
    });
    expect(await checkTelegramWebhookRateLimit(admin, 'prod', 'rl-chat', 60, 2)).toEqual({
      allowed: false,
      shouldWarn: true,
    });
    expect(await checkTelegramWebhookRateLimit(admin, 'prod', 'rl-chat', 60, 2)).toEqual({
      allowed: false,
      shouldWarn: false,
    });

    // error_log redacts secrets and prunes rows > 14 days old
    await logNotificationError({
      admin,
      source: 'test',
      job: 'daily',
      message: 'Failed bot12345:SECRET_TOKEN Bearer my-cron-secret',
      context: { token: 'should-redact', email: 'user@example.com' },
    });
    expect(dbState.db.error_log[0].message).not.toContain('SECRET_TOKEN');
    expect(dbState.db.error_log[0].message).not.toContain('my-cron-secret');
    expect((dbState.db.error_log[0].context as Record<string, unknown>).token).toBe('[REDACTED]');

    dbState.db.error_log.push({
      id: 9999,
      source: 'old',
      job: 'daily',
      message: 'old',
      created_at: new Date(Date.now() - 15 * 86400_000).toISOString(),
    });
    const pruned = await pruneOldErrorLogs(admin);
    expect(pruned).toBe(1);
    expect(dbState.db.error_log).toHaveLength(1);
  });
});
