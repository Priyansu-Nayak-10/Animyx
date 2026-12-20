import { createAdminClient } from '@/lib/supabase/admin';
import type { BotEnv } from '@/lib/auth/roles';

export async function checkTelegramWebhookRateLimit(
  admin: ReturnType<typeof createAdminClient>,
  botEnv: BotEnv,
  chatId: string,
  windowSec = 60,
  maxRequests = 20,
): Promise<{ allowed: boolean; shouldWarn: boolean }> {
  try {
    const { data, error } = await admin.rpc('check_telegram_rate_limit', {
      p_bot_env: botEnv,
      p_chat_id: chatId,
      p_window_sec: windowSec,
      p_max_requests: maxRequests,
    });
    if (error || !data) {
      return { allowed: true, shouldWarn: false };
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return { allowed: true, shouldWarn: false };
    return {
      allowed: row.allowed !== false,
      shouldWarn: Boolean(row.should_warn),
    };
  } catch {
    return { allowed: true, shouldWarn: false };
  }
}
