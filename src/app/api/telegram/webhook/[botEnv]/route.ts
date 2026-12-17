import { NextResponse } from 'next/server';
import { handleTelegramWebhook } from '@/lib/notifications/telegramWebhook';

export async function POST(
  req: Request,
  context: { params: Promise<{ botEnv: string }> },
) {
  const { botEnv } = await context.params;
  if (botEnv !== 'dev' && botEnv !== 'prod') {
    return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
  }
  return handleTelegramWebhook(req, botEnv);
}
