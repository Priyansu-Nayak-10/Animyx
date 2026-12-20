import { createAdminClient } from '@/lib/supabase/admin';
import { sanitizeErrorText } from '@/lib/notifications/failureWarning';

const ERROR_LOG_RETENTION_DAYS = 14;
const SENSITIVE_KEY_RE = /token|secret|password|authorization|key|cookie/i;

export function sanitizeErrorContext(value: unknown, depth = 0): unknown {
  if (value == null) return null;
  if (depth > 3) return '[TRUNCATED]';
  if (typeof value === 'string') return sanitizeErrorText(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((v) => sanitizeErrorContext(v, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 20)) {
      out[k] = SENSITIVE_KEY_RE.test(k) ? '[REDACTED]' : sanitizeErrorContext(v, depth + 1);
    }
    return out;
  }
  return String(value).slice(0, 100);
}

export async function logNotificationError(params: {
  source: string;
  job?: string | null;
  message: string;
  context?: Record<string, unknown> | null;
  admin?: ReturnType<typeof createAdminClient>;
}): Promise<void> {
  try {
    const admin = params.admin ?? createAdminClient();
    const safeMsg = sanitizeErrorText(params.message).slice(0, 500) || 'Unknown error';
    const safeContext = params.context ? sanitizeErrorContext(params.context) : null;
    await admin.from('error_log').insert({
      source: params.source.slice(0, 64),
      job: params.job ? params.job.slice(0, 64) : null,
      message: safeMsg,
      context: safeContext,
    });
  } catch {
    // Fire-and-forget: logging failure must never throw or affect the caller
  }
}

export async function pruneOldErrorLogs(
  admin: ReturnType<typeof createAdminClient>,
  nowMs: number = Date.now(),
): Promise<number> {
  try {
    const cutoffIso = new Date(
      nowMs - ERROR_LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();
    const { data, error } = await admin
      .from('error_log')
      .delete()
      .lt('created_at', cutoffIso)
      .select('id');
    if (error) return 0;
    return data?.length ?? 0;
  } catch {
    return 0;
  }
}
