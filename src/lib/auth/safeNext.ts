const AUTH_PATHS = [
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/auth/callback',
];

function isValidRelativePath(value: string, allowResetPassword = false): boolean {
  if (!value.startsWith('/')) return false;
  if (value.startsWith('//') || value.startsWith('/\\')) return false;
  if (/[\u0000-\u001f\u007f]/.test(value)) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) return false;

  const pathOnly = value.split(/[?#]/)[0] || '/';
  for (const authPath of AUTH_PATHS) {
    if (allowResetPassword && authPath === '/reset-password') continue;
    if (pathOnly === authPath || pathOnly.startsWith(`${authPath}/`)) {
      return false;
    }
  }
  return true;
}

/**
 * Validates and sanitizes a `next` redirect path to prevent open redirects
 * and auth redirect loops. Returns `/` for any unsafe or invalid target.
 */
export function safeNext(
  raw?: string | null,
  opts?: { allowResetPassword?: boolean },
): string {
  if (!raw || typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  const allowReset = Boolean(opts?.allowResetPassword);
  if (!trimmed || !isValidRelativePath(trimmed, allowReset)) return '/';

  let decoded: string;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return '/';
  }

  if (!isValidRelativePath(decoded, allowReset)) return '/';
  return trimmed;
}
