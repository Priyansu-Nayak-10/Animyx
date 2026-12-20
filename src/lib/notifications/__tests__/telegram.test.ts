import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockAdminClient, createMockDb } from './mockSupabase';

const dbState = { db: createMockDb() };

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => createMockAdminClient(dbState.db),
}));

import {
  resetTelegramPaceForTests,
  sendTelegramAlert,
  sendTelegramPhoto,
  splitTelegramHtmlMessage,
  TELEGRAM_CAPTION_LIMIT,
  TELEGRAM_MESSAGE_LIMIT,
  truncateTelegramHtml,
} from '@/lib/notifications/telegram';

describe('telegram client reliability, formatting & fallbacks', () => {
  beforeEach(() => {
    process.env.TELEGRAM_PROD_BOT_TOKEN = 'test-prod-token';
    dbState.db = createMockDb({
      telegram_links: [{ user_id: 'u1', chat_id: 'chat-1', bot_env: 'prod', send_enabled: true }],
    });
    resetTelegramPaceForTests();
    vi.restoreAllMocks();
  });

  it('honors 429 retry_after and succeeds on retry, or returns ok:false if still failing', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: false, parameters: { retry_after: 0.01 } }), {
          status: 429,
        }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await sendTelegramAlert({
      userId: 'u1',
      chatId: 'chat-1',
      htmlMessage: '<b>Hello</b>',
    });
    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Exhausted 429 returns ok:false (never marked sent)
    resetTelegramPaceForTests();
    const failFetch = vi.fn().mockImplementation(
      async () =>
        new Response(JSON.stringify({ ok: false, parameters: { retry_after: 0.01 } }), {
          status: 429,
        }),
    );
    vi.stubGlobal('fetch', failFetch);
    const failRes = await sendTelegramAlert({
      userId: 'u1',
      chatId: 'chat-1',
      htmlMessage: '<b>Fail</b>',
    });
    expect(failRes.ok).toBe(false);
  });

  it('truncates long captions to <= 1024 with valid HTML and splits long /today messages > 4096', () => {
    const longTitle = 'A '.repeat(600);
    const caption = `<b>📺 New Episode</b>\n<b>${longTitle}</b>\nEpisode 1 is out now!`;
    const truncated = truncateTelegramHtml(caption, TELEGRAM_CAPTION_LIMIT);

    expect(truncated.length).toBeLessThanOrEqual(TELEGRAM_CAPTION_LIMIT);
    expect(truncated.endsWith('…')).toBe(true);
    expect((truncated.match(/<b>/g) ?? []).length).toBe((truncated.match(/<\/b>/g) ?? []).length);

    const lines = Array.from({ length: 100 }, (_, i) => `• <a href="https://animyx.app/anime/${i}">Anime Title Number ${i} With Extra Words</a> — Ep ${i}`);
    const bigHtml = `<b>Today's Episodes (UTC)</b>\n\n${lines.join('\n')}`;
    expect(bigHtml.length).toBeGreaterThan(TELEGRAM_MESSAGE_LIMIT);

    const chunks = splitTelegramHtmlMessage(bigHtml, TELEGRAM_MESSAGE_LIMIT);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(TELEGRAM_MESSAGE_LIMIT);
    }
  });

  it('falls back to buttonless message on inline_keyboard rejection and plain text on photo failure', async () => {
    const fetchMock = vi
      .fn()
      // 1st call: sendPhoto rejected for button URL
      .mockResolvedValueOnce(
        new Response('Bad Request: inline keyboard button URL invalid', { status: 400 }),
      )
      // 2nd call: sendPhoto without buttons rejected for bad image
      .mockResolvedValueOnce(new Response('Bad Request: wrong file identifier', { status: 400 }))
      // 3rd call: sendMessage with buttons rejected for button URL
      .mockResolvedValueOnce(
        new Response('Bad Request: inline keyboard button URL invalid', { status: 400 }),
      )
      // 4th call: sendMessage without buttons succeeds
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await sendTelegramPhoto({
      userId: 'u1',
      chatId: 'chat-1',
      photoUrl: 'https://bad.example/img.jpg',
      caption: '<b>Test</b>',
      inlineKeyboard: [[{ text: 'Open', url: 'http://localhost:3000/anime/1' }]],
    });

    expect(res.ok).toBe(true);
    expect(res.fallbackUsed).toContain('plain_text');
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('marks link inactive and logs 403 event when Telegram returns 403', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('Forbidden: bot was blocked by the user', { status: 403 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await sendTelegramAlert({
      userId: 'u1',
      chatId: 'chat-1',
      htmlMessage: '<b>Alert</b>',
    });

    expect(res.ok).toBe(false);
    expect(dbState.db.telegram_links[0].chat_id).toBeNull();
    expect(dbState.db.telegram_links[0].send_enabled).toBe(false);
    expect(dbState.db.telegram_403_events).toHaveLength(1);
    expect(dbState.db.telegram_403_events[0].user_id).toBe('u1');
  });
});
