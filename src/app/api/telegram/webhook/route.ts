import { handleTelegramWebhook } from '@/lib/notifications/telegramWebhook';

export async function POST(req: Request) {
  return handleTelegramWebhook(req, 'prod');
}
