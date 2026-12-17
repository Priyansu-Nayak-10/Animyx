import type { User } from '@supabase/supabase-js';

export type BotEnv = 'dev' | 'prod';

function parseAdminUserIds(): Set<string> {
  const raw = process.env.ADMIN_USER_IDS ?? '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Server-side admin check.
 * Matches the authenticated Supabase user's UUID against the server-only
 * ADMIN_USER_IDS environment variable.
 */
export function isAdminUser(user: User | null | undefined): boolean {
  if (!user?.id) {
    return false;
  }
  const admins = parseAdminUserIds();
  if (admins.size === 0) {
    return false;
  }
  return admins.has(user.id.trim().toLowerCase());
}

export function getUserBotEnv(user: User | null | undefined): BotEnv {
  return isAdminUser(user) ? 'dev' : 'prod';
}
