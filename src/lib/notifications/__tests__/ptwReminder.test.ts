import { describe, expect, it, vi } from 'vitest';
import { getActiveTelegramMap } from '@/lib/notifications/cronRunner';
import { runPtwMonthlyReminder } from '@/lib/notifications/ptwReminder';
import { createMockAdminClient, createMockDb } from './mockSupabase';

describe('Plan to Watch monthly reminder', () => {
  const nineAmUtcMs = Date.parse('2027-01-01T09:00:00.000Z');

  it('defaults to dry-run when env flag is not enabled (logs counts, sends nothing)', async () => {
    const prev = process.env.ENABLE_PTW_MONTHLY_REMINDER;
    delete process.env.ENABLE_PTW_MONTHLY_REMINDER;
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

    const db = createMockDb({
      profiles: [{ id: 'u1', timezone: 'UTC', notify_ptw_monthly: true, last_ptw_reminder_at: null }],
      telegram_links: [{ user_id: 'u1', chat_id: 'c1', bot_env: 'prod', send_enabled: true }],
      library_entries: [{ user_id: 'u1', anilist_id: 1, status: 'plan_to_watch', title: 'Frieren' }],
    });
    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendAlert = vi.fn().mockResolvedValue({ ok: true });

    const res = await runPtwMonthlyReminder(admin, tgMap, {
      nowMs: () => nineAmUtcMs,
      sendAlert,
    });

    expect(res.dryRun).toBe(true);
    expect(res.checked).toBe(1);
    expect(res.sent).toBe(0);
    expect(sendAlert).not.toHaveBeenCalled();
    expect(db.alerts).toHaveLength(0);

    infoSpy.mockRestore();
    if (prev !== undefined) process.env.ENABLE_PTW_MONTHLY_REMINDER = prev;
  });

  it('sends at most one grouped message per user per month and skips empty lists & opt-outs', async () => {
    const db = createMockDb({
      profiles: [
        { id: 'u1', timezone: 'UTC', notify_ptw_monthly: true, last_ptw_reminder_at: null },
        { id: 'u2', timezone: 'UTC', notify_ptw_monthly: false, last_ptw_reminder_at: null },
        { id: 'u3', timezone: 'UTC', notify_ptw_monthly: true, last_ptw_reminder_at: null },
      ],
      telegram_links: [
        { user_id: 'u1', chat_id: 'c1', bot_env: 'prod', send_enabled: true },
        { user_id: 'u2', chat_id: 'c2', bot_env: 'prod', send_enabled: true },
        { user_id: 'u3', chat_id: 'c3', bot_env: 'prod', send_enabled: true },
      ],
      library_entries: [
        { user_id: 'u1', anilist_id: 1, status: 'plan_to_watch', title: 'Frieren' },
        { user_id: 'u1', anilist_id: 2, status: 'plan_to_watch', title: 'Dandadan' },
        { user_id: 'u2', anilist_id: 3, status: 'plan_to_watch', title: 'Opted Out Show' },
        // u3 has no plan_to_watch entries
      ],
    });
    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendAlert = vi.fn().mockResolvedValue({ ok: true });

    const first = await runPtwMonthlyReminder(admin, tgMap, {
      dryRun: false,
      nowMs: () => nineAmUtcMs,
      sendAlert,
    });

    expect(first.sent).toBe(1);
    expect(first.skipped).toBe(1); // u3 empty
    expect(sendAlert).toHaveBeenCalledTimes(1);
    expect(sendAlert.mock.calls[0][0].htmlMessage).toContain('Frieren');
    expect(sendAlert.mock.calls[0][0].htmlMessage).toContain('Dandadan');
    expect(sendAlert.mock.calls[0][0].htmlMessage).toContain('/library?tab=plan_to_watch');

    // Second run in same month must NOT send again (even if last_ptw_reminder_at were cleared, alerts unique key blocks it)
    const second = await runPtwMonthlyReminder(admin, tgMap, {
      dryRun: false,
      nowMs: () => nineAmUtcMs + 3600_000,
      sendAlert,
    });
    expect(second.sent).toBe(0);
    expect(sendAlert).toHaveBeenCalledTimes(1);
  });

  it('respects quiet hours and defers via alerts table', async () => {
    // 09:00 UTC with quiet hours 08 -> 12
    const db = createMockDb({
      profiles: [
        {
          id: 'u1',
          timezone: 'UTC',
          notify_ptw_monthly: true,
          last_ptw_reminder_at: null,
          quiet_start_hour: 8,
          quiet_end_hour: 12,
        },
      ],
      telegram_links: [{ user_id: 'u1', chat_id: 'c1', bot_env: 'prod', send_enabled: true }],
      library_entries: [{ user_id: 'u1', anilist_id: 1, status: 'plan_to_watch', title: 'Frieren' }],
    });
    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendAlert = vi.fn().mockResolvedValue({ ok: true });

    const res = await runPtwMonthlyReminder(admin, tgMap, {
      dryRun: false,
      nowMs: () => nineAmUtcMs,
      sendAlert,
    });

    expect(res.deferred).toBe(1);
    expect(res.sent).toBe(0);
    expect(sendAlert).not.toHaveBeenCalled();
    expect(db.alerts).toHaveLength(1);
    expect(db.alerts[0].status).toBe('pending');
    expect(db.alerts[0].dedupe_key).toBe('ptw-2027-01');
    expect(db.alerts[0].deliver_after).toBe('2027-01-01T12:00:00.000Z');
  });

  it('marks failed send as failed for later retry without setting last_ptw_reminder_at', async () => {
    const db = createMockDb({
      profiles: [{ id: 'u1', timezone: 'UTC', notify_ptw_monthly: true, last_ptw_reminder_at: null }],
      telegram_links: [{ user_id: 'u1', chat_id: 'c1', bot_env: 'prod', send_enabled: true }],
      library_entries: [{ user_id: 'u1', anilist_id: 1, status: 'plan_to_watch', title: 'Frieren' }],
    });
    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendAlert = vi.fn().mockResolvedValue({ ok: false, error: 'Telegram 503' });

    const res = await runPtwMonthlyReminder(admin, tgMap, {
      dryRun: false,
      nowMs: () => nineAmUtcMs,
      sendAlert,
    });

    expect(res.failed).toBe(1);
    expect(db.alerts[0].status).toBe('failed');
    expect(db.profiles[0].last_ptw_reminder_at).toBeNull();
  });

  it('does not crash when migration 0022 columns are missing', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fakeAdmin = {
      from: () => ({
        select: vi.fn().mockResolvedValue({
          data: null,
          error: { code: '42703', message: 'column profiles.notify_ptw_monthly does not exist' },
        }),
      }),
    } as never;

    const res = await runPtwMonthlyReminder(fakeAdmin, new Map(), {
      dryRun: false,
      nowMs: () => nineAmUtcMs,
    });

    expect(res).toEqual({
      dryRun: false,
      checked: 0,
      wouldSend: 0,
      sent: 0,
      deferred: 0,
      skipped: 0,
      failed: 0,
    });
    warnSpy.mockRestore();
  });

  it('dry-run counts wouldSend accurately across multiple users without sending', async () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const db = createMockDb({
      profiles: [
        { id: 'u1', timezone: 'UTC', notify_ptw_monthly: true, last_ptw_reminder_at: null },
        { id: 'u2', timezone: 'UTC', notify_ptw_monthly: true, last_ptw_reminder_at: null },
        { id: 'u3', timezone: 'UTC', notify_ptw_monthly: false, last_ptw_reminder_at: null },
      ],
      telegram_links: [
        { user_id: 'u1', chat_id: 'c1', bot_env: 'prod', send_enabled: true },
        { user_id: 'u2', chat_id: 'c2', bot_env: 'prod', send_enabled: true },
        { user_id: 'u3', chat_id: 'c3', bot_env: 'prod', send_enabled: true },
      ],
      library_entries: [
        { user_id: 'u1', anilist_id: 1, status: 'plan_to_watch', title: 'Frieren' },
        { user_id: 'u3', anilist_id: 2, status: 'plan_to_watch', title: 'Dandadan' },
        // u2 has empty PTW
      ],
    });
    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendAlert = vi.fn();

    const res = await runPtwMonthlyReminder(admin, tgMap, {
      dryRun: true,
      nowMs: () => nineAmUtcMs,
      sendAlert,
    });

    expect(res).toEqual({
      dryRun: true,
      checked: 2,
      wouldSend: 1,
      sent: 0,
      deferred: 0,
      skipped: 1,
      failed: 0,
    });
    expect(sendAlert).not.toHaveBeenCalled();
    infoSpy.mockRestore();
  });

  it('skips December 2026, supports catch-up from Jan 1 2027, and limits picks to 5', async () => {
    const dec2026Ms = Date.parse('2026-12-25T10:00:00.000Z');
    const jan1Morning8Am = Date.parse('2027-01-01T08:00:00.000Z');
    const jan2CatchupMs = Date.parse('2027-01-02T14:00:00.000Z');

    const db = createMockDb({
      profiles: [{ id: 'u1', timezone: 'UTC', notify_ptw_monthly: true, last_ptw_reminder_at: null }],
      telegram_links: [{ user_id: 'u1', chat_id: 'c1', bot_env: 'prod', send_enabled: true }],
      library_entries: Array.from({ length: 7 }, (_, i) => ({
        user_id: 'u1',
        anilist_id: i + 1,
        status: 'plan_to_watch',
        title: `Show ${i + 1}`,
      })),
    });
    const admin = createMockAdminClient(db) as never;
    const tgMap = await getActiveTelegramMap(admin);
    const sendAlert = vi.fn().mockResolvedValue({ ok: true });

    // Dec 2026 -> sends nothing
    const decRes = await runPtwMonthlyReminder(admin, tgMap, {
      dryRun: false,
      nowMs: () => dec2026Ms,
      sendAlert,
    });
    expect(decRes.sent).toBe(0);

    // Jan 1 at 8 AM (before 9 AM) -> sends nothing
    const earlyRes = await runPtwMonthlyReminder(admin, tgMap, {
      dryRun: false,
      nowMs: () => jan1Morning8Am,
      sendAlert,
    });
    expect(earlyRes.sent).toBe(0);

    // Jan 2 catch-up -> sends once with 5 picks + "...and 2 more"
    const catchupRes = await runPtwMonthlyReminder(admin, tgMap, {
      dryRun: false,
      nowMs: () => jan2CatchupMs,
      sendAlert,
    });
    expect(catchupRes.sent).toBe(1);
    const html = sendAlert.mock.calls[0][0].htmlMessage as string;
    expect(html).toContain('and 2 more');

    // Second run later in Jan 2027 -> sends nothing
    const again = await runPtwMonthlyReminder(admin, tgMap, {
      dryRun: false,
      nowMs: () => jan2CatchupMs + 3600_000,
      sendAlert,
    });
    expect(again.sent).toBe(0);
    expect(sendAlert).toHaveBeenCalledTimes(1);
  });
});
