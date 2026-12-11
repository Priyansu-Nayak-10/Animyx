import { createAdminClient } from '@/lib/supabase/admin';

export type PersistentCacheTable = 'airing_schedule_cache' | 'anime_updates_cache';

export interface PersistentCacheReadResult<T> {
  data: T;
  updatedAt: string;
}

export async function readPersistentCache<T>(
  table: PersistentCacheTable,
  cacheKey: string,
): Promise<PersistentCacheReadResult<T> | null> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from(table)
      .select('payload, updated_at')
      .eq('cache_key', cacheKey)
      .maybeSingle();

    if (error || !data || !data.payload) return null;
    return {
      data: data.payload as T,
      updatedAt: String(data.updated_at),
    };
  } catch {
    return null;
  }
}

export async function writePersistentCache<T>(
  table: PersistentCacheTable,
  cacheKey: string,
  payload: T,
): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin.from(table).upsert(
      {
        cache_key: cacheKey,
        payload,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'cache_key' },
    );
  } catch {
    // Non-fatal: cache write failure must never break page rendering
  }
}

export function formatLastUpdatedNote(isoTimestamp: string): string {
  try {
    const dt = new Date(isoTimestamp);
    if (Number.isNaN(dt.getTime())) return 'Showing saved data';
    return `Last updated ${dt.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })}`;
  } catch {
    return 'Showing saved data';
  }
}
