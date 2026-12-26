import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockAdminClient, createMockDb } from './mockSupabase';

const dbState = { db: createMockDb() };

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => createMockAdminClient(dbState.db),
}));

import { handleTelegramWebhook } from '@/lib/notifications/telegramWebhook';
import { buildDevLiveStatusLine } from '@/lib/notifications/devCommands';
import { buildUserConnectedHtml, buildUserWelcomeBackHtml } from '@/lib/notifications/botMessages';

function makeReq(botEnv: 'prod' | 'dev', body: unknown) {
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

describe('welcome, /help, dev console, and HTML escaping', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://animyx.app';
    process.env.TELEGRAM_PROD_BOT_TOKEN = 'prod-token';
    process.env.TELEGRAM_PROD_WEBHOOK_SECRET = 'prod-secret';
    process.env.TELEGRAM_DEV_BOT_TOKEN = 'dev-token';
    process.env.TELEGRAM_DEV_WEBHOOK_SECRET = 'dev-secret';
    process.env.DEV_TELEGRAM_CHAT_ID = 'dev-chat-999';
    process.env.ADMIN_USER_IDS = 'admin-uuid-1';
    vi.restoreAllMocks();
  });

  it('handles unlinked /start, linked /start, valid token, and invalid/expired token', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const future = new Date(Date.now() + 10 * 60_000).toISOString();
    const past = new Date(Date.now() - 60_000).toISOString();
    dbState.db = createMockDb({
      profiles: [{ id: 'u1', username: 'Kira_01' }],
      telegram_links: [
        { user_id: 'u1', bot_env: 'prod', link_token: 'tok-ok', link_token_expires_at: future, chat_id: null },
        { user_id: 'u2', bot_env: 'prod', link_token: 'tok-exp', link_token_expires_at: past, chat_id: null },
      ],
    });

    // 1. Unlinked plain /start -> full welcome + Connect button
    await handleTelegramWebhook(
      makeReq('prod', { message: { text: '/start', chat: { id: 500 } } }),
      'prod',
    );
    const welcomeBody = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(welcomeBody.parse_mode).toBe('HTML');
    expect(welcomeBody.text).toContain('Welcome to Animyx!');
    expect(welcomeBody.reply_markup.inline_keyboard[0][0].url).toBe(
      'https://animyx.app/profile?tab=settings',
    );

    // 2. Expired token -> link failed + Connect button
    await handleTelegramWebhook(
      makeReq('prod', { message: { text: '/start tok-exp', chat: { id: 500 } } }),
      'prod',
    );
    const failBody = JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string);
    expect(failBody.text).toContain("That link didn't work");
    expect(failBody.reply_markup.inline_keyboard[0][0].url).toBe(
      'https://animyx.app/profile?tab=settings',
    );

    // 3. Valid token -> connected message
    await handleTelegramWebhook(
      makeReq('prod', {
        message: {
          text: '/start tok-ok',
          chat: { id: 500 },
          from: { first_name: 'TelegramFirst', username: 'tg_handle' },
        },
      }),
      'prod',
    );
    const connBody = JSON.parse((fetchMock.mock.calls[2][1] as RequestInit).body as string);
    expect(connBody.text).toContain('Account connected!');
    expect(connBody.text).toContain('Kira_01');
    expect(connBody.text).not.toContain('TelegramFirst');
    expect(connBody.text).not.toContain('tg_handle');
    expect(connBody.text).toContain('Menu');
    expect(connBody.text).toContain('/help');

    // 4. Linked plain /start -> welcome back + 3 shortcut buttons
    await handleTelegramWebhook(
      makeReq('prod', { message: { text: '/start', chat: { id: 500 } } }),
      'prod',
    );
    const backBody = JSON.parse((fetchMock.mock.calls[3][1] as RequestInit).body as string);
    expect(backBody.text).toContain('Welcome back, Kira_01!');
    expect(backBody.reply_markup.inline_keyboard[0].map((b: { text: string }) => b.text)).toEqual([
      'Next episodes',
      'Calendar',
      'Alerts',
    ]);
  });

  it('prompts unlinked users on personal commands, allows /help, and replies to random text', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    dbState.db = createMockDb();

    await handleTelegramWebhook(
      makeReq('prod', { message: { text: '/watching', chat: { id: 600 } } }),
      'prod',
    );
    const watchBody = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(watchBody.text).toContain('Connect your Animyx account');
    expect(watchBody.reply_markup.inline_keyboard[0][0].url).toContain('/profile?tab=settings');

    await handleTelegramWebhook(
      makeReq('prod', { message: { text: '/help', chat: { id: 600 } } }),
      'prod',
    );
    const helpBody = JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string);
    expect(helpBody.text).toContain('/watching');
    expect(helpBody.reply_markup.inline_keyboard[0][0].url).toContain('/profile?tab=settings');

    await handleTelegramWebhook(
      makeReq('prod', { message: { text: 'hello there', chat: { id: 600 } } }),
      'prod',
    );
    const randBody = JSON.parse((fetchMock.mock.calls[2][1] as RequestInit).body as string);
    expect(randBody.text).toContain('/help');
  });

  it('keeps dev bot silent for unauthorized users (and logs to error_log), shows console for admin', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const recent = new Date(Date.now() - 10 * 60_000).toISOString();
    dbState.db = createMockDb({
      cron_job_runs: [
        { id: 1, job: 'episodes', status: 'success', started_at: recent, finished_at: recent },
      ],
    });

    // Unauthorized chat -> 0 fetch calls, logged to error_log without chatId
    await handleTelegramWebhook(
      makeReq('dev', { message: { text: '/start', chat: { id: 88888 } } }),
      'dev',
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(dbState.db.error_log).toHaveLength(1);
    expect(JSON.stringify(dbState.db.error_log[0])).not.toContain('88888');

    // Unauthorized callback button -> 0 fetch calls
    await handleTelegramWebhook(
      makeReq('dev', {
        callback_query: { id: 'cq-unauth', data: 'dev:status', message: { message_id: 1, chat: { id: 88888 } } },
      }),
      'dev',
    );
    expect(fetchMock).not.toHaveBeenCalled();

    // Unconnected admin (recognized via DEV_TELEGRAM_CHAT_ID, no telegram_links row) -> connect prompt
    await handleTelegramWebhook(
      makeReq('dev', { message: { text: '/start', chat: { id: 'dev-chat-999' } } }),
      'dev',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const unconnBody = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(unconnBody.text).toContain('Connect your Animyx admin account');

    // Connected admin -> welcome with website username + console buttons + live status
    dbState.db.profiles.push({ id: 'admin-uuid-1', username: 'Admin_07' });
    dbState.db.telegram_links.push({
      user_id: 'admin-uuid-1',
      chat_id: 'dev-chat-999',
      bot_env: 'dev',
      send_enabled: true,
    });
    await handleTelegramWebhook(
      makeReq('dev', {
        message: {
          text: '/start',
          chat: { id: 'dev-chat-999' },
          from: { first_name: 'PersonalName', username: 'personal_handle' },
        },
      }),
      'dev',
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const devBody = JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string);
    expect(devBody.text).toContain('Admin account connected');
    expect(devBody.text).toContain('Admin_07');
    expect(devBody.text).not.toContain('PersonalName');
    expect(devBody.text).not.toContain('personal_handle');
    expect(devBody.text).toContain('🟢 all jobs healthy');
    expect(devBody.text).toContain('/help');
    expect(devBody.reply_markup.inline_keyboard[0].map((b: { text: string }) => b.text)).toEqual([
      'Status',
      'Jobs',
      'Logs',
    ]);

    // Test commands still work on dev bot even when admin user-facing alerts are OFF
    dbState.db.profiles[0] = {
      id: 'admin-uuid-1',
      username: 'Admin_07',
      notify_new_episode: false,
      notify_final_episode: false,
      notify_sequel: false,
      notify_dub: false,
      notify_ptw_monthly: false,
    };
    await handleTelegramWebhook(
      makeReq('dev', { message: { text: '/testepisode', chat: { id: 'dev-chat-999' } } }),
      'dev',
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const testEpBody = JSON.parse((fetchMock.mock.calls[2][1] as RequestInit).body as string);
    expect(testEpBody.text).toContain('[TEST]');
  });

  it('computes dev live status line for healthy, failing, and lookup-error cases', async () => {
    const now = Date.UTC(2026, 11, 20, 12, 0, 0);
    const tenMinAgo = new Date(now - 10 * 60_000).toISOString();

    dbState.db = createMockDb({
      cron_job_runs: [
        { id: 1, job: 'episodes', status: 'success', started_at: tenMinAgo, finished_at: tenMinAgo },
      ],
    });
    expect(await buildDevLiveStatusLine(createMockAdminClient(dbState.db) as never, now)).toBe(
      '🟢 all jobs healthy (last sync 10m ago)',
    );

    dbState.db.cron_job_runs.push({
      id: 2,
      job: 'daily',
      status: 'failed',
      started_at: new Date(now - 5 * 60_000).toISOString(),
    });
    expect(await buildDevLiveStatusLine(createMockAdminClient(dbState.db) as never, now)).toBe(
      '🔴 daily (failed)',
    );

    const brokenAdmin = {
      from() {
        throw new Error('DB down');
      },
    } as never;
    expect(await buildDevLiveStatusLine(brokenAdmin, now)).toBe('status unavailable');
  });

  it('escapes HTML special characters in names containing _ . - ! & < >', () => {
    const tricky = 'Re:Zero_2.0-! & <Tag>';
    const connected = buildUserConnectedHtml(tricky);
    const back = buildUserWelcomeBackHtml(tricky);
    expect(connected).toContain('Re:Zero_2.0-! &amp; &lt;Tag&gt;');
    expect(back).toContain('Re:Zero_2.0-! &amp; &lt;Tag&gt;');
  });
});
