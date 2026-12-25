import { describe, expect, it, vi } from 'vitest';
import { acquireCronLock, releaseCronLock, withCronLock } from '@/lib/notifications/cronLock';
import { createMockAdminClient, createMockDb } from './mockSupabase';

describe('cronLock per-job DB lease', () => {
  it('blocks overlapping runs of the same job while allowing other jobs independently', async () => {
    const db = createMockDb();
    const admin = createMockAdminClient(db) as never;

    const first = await acquireCronLock(admin, 'episodes');
    expect(first.acquired).toBe(true);

    const overlapping = await acquireCronLock(admin, 'episodes');
    expect(overlapping.acquired).toBe(false);

    const otherJob = await acquireCronLock(admin, 'daily');
    expect(otherJob.acquired).toBe(true);

    const sequelsJob = await acquireCronLock(admin, 'sequels');
    expect(sequelsJob.acquired).toBe(true);

    const dubsJob = await acquireCronLock(admin, 'dubs');
    expect(dubsJob.acquired).toBe(true);

    await releaseCronLock(admin, 'episodes', first);
    await releaseCronLock(admin, 'daily', otherJob);
    await releaseCronLock(admin, 'sequels', sequelsJob);
    await releaseCronLock(admin, 'dubs', dubsJob);

    const afterRelease = await acquireCronLock(admin, 'episodes');
    expect(afterRelease.acquired).toBe(true);
    await releaseCronLock(admin, 'episodes', afterRelease);
  });

  it('releases the lock on both success and failure in withCronLock', async () => {
    const db = createMockDb();
    const admin = createMockAdminClient(db) as never;

    await expect(
      withCronLock(admin, 'digest', async () => {
        throw new Error('Boom');
      }),
    ).rejects.toThrow('Boom');

    expect(db.cron_job_locks).toHaveLength(0);

    const res = await withCronLock(admin, 'digest', async () => 'ok');
    expect(res).toEqual({ locked: true, result: 'ok' });
    expect(db.cron_job_locks).toHaveLength(0);
  });

  it('reclaims a stale expired lock and prevents old owner from releasing new owner lock', async () => {
    const db = createMockDb({
      cron_job_locks: [
        {
          job: 'episodes',
          owner_token: 'crashed-run-token',
          locked_until: new Date(Date.now() - 60_000).toISOString(),
          updated_at: new Date(Date.now() - 120_000).toISOString(),
        },
      ],
    });
    const admin = createMockAdminClient(db) as never;

    const reclaimed = await acquireCronLock(admin, 'episodes');
    expect(reclaimed.acquired).toBe(true);
    expect(db.cron_job_locks[0].owner_token).toBe(reclaimed.ownerToken);

    // Late release from the crashed run must NOT release the new owner's lock
    await releaseCronLock(admin, 'episodes', { acquired: true, ownerToken: 'crashed-run-token' });
    expect(db.cron_job_locks).toHaveLength(1);
    expect(db.cron_job_locks[0].owner_token).toBe(reclaimed.ownerToken);
  });

  it('fails open without crashing when migration 0021 is not applied yet', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fakeAdmin = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { code: '42883', message: 'function public.acquire_cron_job_lock does not exist' },
      }),
    } as never;

    const lease = await acquireCronLock(fakeAdmin, 'episodes');
    expect(lease.acquired).toBe(true);
    expect(lease.degraded).toBe(true);

    // Release is a no-op when degraded
    await releaseCronLock(fakeAdmin, 'episodes', lease);
    warnSpy.mockRestore();
  });
});
