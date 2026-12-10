import crypto from 'node:crypto';

/**
 * Constant-time string comparison using SHA-256 digests so unequal lengths do not leak.
 * Fails closed: returns false when either input is missing or empty.
 */
export function safeEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}
