import crypto from 'node:crypto';
import type { createAdminClient } from '@/lib/supabase/admin';

export type CronLockJob = 'episodes' | 'daily' | 'digest' | 'sequels' | 'dubs';

export interface CronLease {
  acquired: boolean;
  ownerToken: string;
  degraded?: boolean;
}

function isMissingMigrationError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = err.code ?? '';
  const msg = (err.message ?? '').toLowerCase();
  return (
    code === '42883' ||
    code === '42P01' ||
    code === 'PGRST202' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}

/**
 * Acquires a per-job DB lease with automatic expiry so crashed runs never block future runs.
 * Fails open if migration 0021 has not been applied yet so pre-migration deploys never crash.
 */
export async function acquireCronLock(
  admin: ReturnType<typeof createAdminClient>,
  job: CronLockJob,
  leaseMs = 90_000,
): Promise<CronLease> {
  const ownerToken = crypto.randomUUID();
  try {
    const { data, error } = await admin.rpc('acquire_cron_job_lock', {
      p_job: job,
      p_owner_token: ownerToken,
      p_lease_ms: leaseMs,
    });

    if (error) {
      if (isMissingMigrationError(error)) {
        console.warn(`[cronLock] Migration 0021 not applied yet (${error.message}); proceeding unlocked`);
        return { acquired: true, ownerToken, degraded: true };
      }
      console.error(`[cronLock] acquire(${job}) error:`, error.message);
      return { acquired: false, ownerToken };
    }

    return { acquired: Boolean(data), ownerToken };
  } catch (err) {
    console.error(`[cronLock] acquire(${job}) threw:`, err instanceof Error ? err.message : String(err));
    return { acquired: false, ownerToken };
  }
}

/**
 * Releases the per-job DB lease if still owned by this run's token.
 */
export async function releaseCronLock(
  admin: ReturnType<typeof createAdminClient>,
  job: CronLockJob,
  lease: CronLease,
): Promise<void> {
  if (!lease.acquired || lease.degraded) return;
  try {
    const { error } = await admin.rpc('release_cron_job_lock', {
      p_job: job,
      p_owner_token: lease.ownerToken,
    });
    if (error && !isMissingMigrationError(error)) {
      console.warn(`[cronLock] release(${job}) warning:`, error.message);
    }
  } catch {
    // Non-fatal: lease auto-expires via locked_until
  }
}

/**
 * Helper to run an async callback under a per-job DB lease, releasing on both success and failure.
 */
export async function withCronLock<T>(
  admin: ReturnType<typeof createAdminClient>,
  job: CronLockJob,
  fn: () => Promise<T>,
  leaseMs = 90_000,
): Promise<{ locked: false } | { locked: true; result: T }> {
  const lease = await acquireCronLock(admin, job, leaseMs);
  if (!lease.acquired) {
    return { locked: false };
  }
  try {
    const result = await fn();
    return { locked: true, result };
  } finally {
    await releaseCronLock(admin, job, lease);
  }
}
