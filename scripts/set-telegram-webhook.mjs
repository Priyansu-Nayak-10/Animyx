/**
 * Registers {NEXT_PUBLIC_APP_URL}/api/telegram/webhook/{env} with Telegram Bot API.
 * Usage:
 *   npm run telegram:set-webhook:dev
 *   npm run telegram:set-webhook:prod
 *   (or: node --env-file=.env.local scripts/set-telegram-webhook.mjs --env=dev)
 */
const envArg = process.argv.find((arg) => arg.startsWith('--env='));
const targetEnv = envArg?.split('=')[1]?.trim();

if (targetEnv !== 'dev' && targetEnv !== 'prod') {
  console.error('Explicit target required: pass --env=dev or --env=prod');
  process.exit(1);
}

const token =
  targetEnv === 'dev'
    ? process.env.TELEGRAM_DEV_BOT_TOKEN?.trim()
    : process.env.TELEGRAM_PROD_BOT_TOKEN?.trim() || process.env.TELEGRAM_BOT_TOKEN?.trim();

const secret =
  targetEnv === 'dev'
    ? process.env.TELEGRAM_DEV_WEBHOOK_SECRET?.trim()
    : process.env.TELEGRAM_PROD_WEBHOOK_SECRET?.trim() || process.env.TELEGRAM_WEBHOOK_SECRET?.trim();

const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim()?.replace(/\/$/, '');

if (!token || !secret || !appUrl) {
  console.error(`Missing ${targetEnv.toUpperCase()} bot token, webhook secret, or NEXT_PUBLIC_APP_URL`);
  process.exit(1);
}

const webhookUrl = `${appUrl}/api/telegram/webhook/${targetEnv}`;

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
    console.error(`Failed to set ${targetEnv} webhook:`, data);
    process.exit(1);
  }
  console.log(`Telegram ${targetEnv} webhook registered:`, webhookUrl);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
