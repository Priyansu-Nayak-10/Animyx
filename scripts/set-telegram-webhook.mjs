/**
 * Registers {NEXT_PUBLIC_APP_URL}/api/telegram/webhook with Telegram Bot API.
 * Run: npm run telegram:set-webhook
 */
const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim()?.replace(/\/$/, '');

if (!token || !secret || !appUrl) {
  console.error('Missing TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, or NEXT_PUBLIC_APP_URL');
  process.exit(1);
}

const webhookUrl = `${appUrl}/api/telegram/webhook`;

async function main() {
  const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: webhookUrl,
      secret_token: secret,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    console.error('Failed to set webhook:', data);
    process.exit(1);
  }
  console.log('Telegram webhook registered:', webhookUrl);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
