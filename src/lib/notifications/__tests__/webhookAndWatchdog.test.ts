import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockAdminClient, createMockDb } from './mockSupabase';

const dbState = { db: createMockDb() };

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => createMockAdminClient(dbState.db),
}));

import { handleTelegramWebhook } from '@/lib/notifications/telegramWebhook';
import {
  maybeSend403SpikeAlert,
  runWatchdogCheck,
  sendDailyHealthSummary,
} from '@/lib/notifications/failureWarning';

function makeWebhookReq(body: unknown, secret = 'prod-secret') {
  return new Request('https://animyx.app/api/telegram/webhook/prod', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-telegram-bot-api-secret-token': secret,
    },
    body: JSON.stringify(body),
  });
}

describe('webhook link tokens, shared chat guard, and watchdog/dev alerts', () => {
  beforeEach(() => {
    process.env.TELEGRAM_PROD_BOT_TOKEN = 'prod-token';
    process.env.TELEGRAM_PROD_WEBHOOK_SECRET = 'prod-secret';
    process.env.TELEGRAM_DEV_BOT_TOKEN = 'dev-token';
    process.env.DEV_TELEGRAM_CHAT_ID = 'dev-chat-999';
    vi.restoreAllMocks();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 })),
    );
  });

  it('enforces single-use, non-expired link tokens and blocks reuse/replay/second account', async () => {
    const future = new Date(Date.now() + 10 * 60_000).toISOString();
    const past = new Date(Date.now() - 60_000).toISOString();
    dbState.db = createMockDb({
      telegram_links: [
        { user_id: 'u1', bot_env: 'prod', link_token: 'tok-valid', link_token_expires_at: future, chat_id: null },
        { user_id: 'u2', bot_env: 'prod', link_token: 'tok-expired', link_token_expires_at: past, chat_id: null },
      ],
    });

    // Expired token rejected
    await handleTelegramWebhook(
      makeWebhookReq({ message: { text: '/start tok-expired', chat: { id: 222 } } }),
      'prod',
    );
    expect(dbState.db.telegram_links[1].chat_id).toBeNull();

    // Valid token links u1 and consumes token
    await handleTelegramWebhook(
      makeWebhookReq({ message: { text: '/start tok-valid', chat: { id: 111 } } }),
      'prod',
    );
    expect(dbState.db.telegram_links[0].chat_id).toBe('111');
    expect(dbState.db.telegram_links[0].link_token).toBeNull();

    // Replay of same token by a second chat/account fails
    await handleTelegramWebhook(
      makeWebhookReq({ message: { text: '/start tok-valid', chat: { id: 333 } } }),
      'prod',
    );
    expect(dbState.db.telegram_links.find((l) => l.chat_id === '333')).toBeUndefined();
  });

  it('prevents two accounts from sharing the same Telegram chat', async () => {
    const future = new Date(Date.now() + 10 * 60_000).toISOString();
    dbState.db = createMockDb({
      telegram_links: [
        { user_id: 'u1', bot_env: 'prod', chat_id: '111', send_enabled: true },
        { user_id: 'u2', bot_env: 'prod', link_token: 'tok-u2', link_token_expires_at: future, chat_id: null },
      ],
    });

    await handleTelegramWebhook(
      makeWebhookReq({ message: { text: '/start tok-u2', chat: { id: 111 } } }),
      'prod',
    );
    expect(dbState.db.telegram_links[1].chat_id).toBeNull();
  });

  it('watchdog alerts once when overdue, avoids repeat spam, and sends recovery once', async () => {
    const now = Date.UTC(2026, 11, 20, 12, 0, 0);
    const threeHoursAgo = new Date(now - 3 * 60 * 60 * 1000).toISOString();
    const oneHourAgo = new Date(now - 60 * 60 * 1000).toISOString();

    dbState.db = createMockDb({
      cron_job_runs: [
        { id: 1, job: 'episodes', status: 'success', started_at: threeHoursAgo, finished_at: threeHoursAgo },
        { id: 2, job: 'daily', status: 'success', started_at: oneHourAgo, finished_at: oneHourAgo },
        { id: 3, job: 'sequels', status: 'success', started_at: oneHourAgo, finished_at: oneHourAgo },
        { id: 4, job: 'dubs', status: 'success', started_at: oneHourAgo, finished_at: oneHourAgo },
      ],
    });
    const admin = createMockAdminClient(dbState.db) as never;
    const sendAlert = vi.fn().mockResolvedValue({ ok: true });

    const first = await runWatchdogCheck(admin, now, sendAlert);
    expect(first.episodesOverdue).toBe(true);
    expect(first.dailyOverdue).toBe(false);
    expect(first.sequelsOverdue).toBe(false);
    expect(first.dubsOverdue).toBe(false);
    expect(first.alertsSent).toBe(1);

    // Second check during same outage does not spam
    const second = await runWatchdogCheck(admin, now + 30 * 60_000, sendAlert);
    expect(second.alertsSent).toBe(0);

    // Recovery after episodes cron succeeds
    const freshIso = new Date(now + 35 * 60_000).toISOString();
    dbState.db.cron_job_runs.push({
      id: 5,
      job: 'episodes',
      status: 'success',
      started_at: freshIso,
      finished_at: freshIso,
    });
    const recovered = await runWatchdogCheck(admin, now + 40 * 60_000, sendAlert);
    expect(recovered.episodesOverdue).toBe(false);
    expect(recovered.recoveriesSent).toBe(1);
    expect(sendAlert).toHaveBeenCalledTimes(2);
  });

  it('watchdog covers sequels and dubs overdue and recovery alerts', async () => {
    const now = Date.UTC(2026, 11, 20, 12, 0, 0);
    const recentIso = new Date(now - 30 * 60_000).toISOString();
    const staleIso = new Date(now - 15 * 60 * 60 * 1000).toISOString();

    dbState.db = createMockDb({
      cron_job_runs: [
        { id: 1, job: 'episodes', status: 'success', started_at: recentIso, finished_at: recentIso },
        { id: 2, job: 'daily', status: 'success', started_at: recentIso, finished_at: recentIso },
        { id: 3, job: 'sequels', status: 'success', started_at: staleIso, finished_at: staleIso },
        { id: 4, job: 'dubs', status: 'success', started_at: staleIso, finished_at: staleIso },
      ],
    });
    const admin = createMockAdminClient(dbState.db) as never;
    const sendAlert = vi.fn().mockResolvedValue({ ok: true });

    const overdue = await runWatchdogCheck(admin, now, sendAlert);
    expect(overdue.sequelsOverdue).toBe(true);
    expect(overdue.dubsOverdue).toBe(true);
    expect(overdue.alertsSent).toBe(2);

    const recoveredIso = new Date(now + 10 * 60_000).toISOString();
    dbState.db.cron_job_runs.push(
      { id: 5, job: 'sequels', status: 'success', started_at: recoveredIso, finished_at: recoveredIso },
      { id: 6, job: 'dubs', status: 'success', started_at: recoveredIso, finished_at: recoveredIso },
    );
    const rec = await runWatchdogCheck(admin, now + 15 * 60_000, sendAlert);
    expect(rec.sequelsOverdue).toBe(false);
    expect(rec.dubsOverdue).toBe(false);
    expect(rec.recoveriesSent).toBe(2);
  });

  it('sends 403 spike alert and daily health summary to DEV_TELEGRAM_CHAT_ID', async () => {
    const now = Date.UTC(2026, 11, 20, 6, 0, 0);
    const recent = new Date(now - 10 * 60_000).toISOString();
    dbState.db = createMockDb({
      telegram_403_events: Array.from({ length: 5 }, (_, i) => ({
        id: i + 1,
        user_id: `u${i}`,
        bot_env: 'prod',
        created_at: recent,
      })),
      telegram_links: [{ user_id: 'u1', chat_id: 'c1', bot_env: 'prod', send_enabled: true }],
      cron_job_runs: [
        { id: 1, job: 'episodes', status: 'success', started_at: recent, finished_at: recent, alerts_sent: 4, alerts_failed: 1 },
      ],
    });
    const admin = createMockAdminClient(dbState.db) as never;
    const sendAlert = vi.fn().mockResolvedValue({ ok: true });

    const spike = await maybeSend403SpikeAlert(admin, now, sendAlert);
    expect(spike.alerted).toBe(true);
    expect(spike.count).toBe(5);

    const summary = await sendDailyHealthSummary(admin, 2, now, sendAlert);
    expect(summary.sent).toBe(true);
    expect(sendAlert).toHaveBeenCalledWith(
      expect.objectContaining({ chatId: 'dev-chat-999', botEnv: 'dev' }),
    );
  });
});
