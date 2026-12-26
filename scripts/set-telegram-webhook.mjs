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

const USER_COMMANDS = [
  { command: 'start', description: 'Welcome or link your Animyx account' },
  { command: 'watching', description: 'Your Watching list' },
  { command: 'completed', description: 'Your Completed list' },
  { command: 'dubwatch', description: 'Your Dub Watch list' },
  { command: 'next', description: 'Upcoming episodes for your Watching list' },
  { command: 'calendar', description: '7-day airing calendar for your Watching list' },
  { command: 'updates', description: 'Latest anime updates' },
  { command: 'search', description: 'Search anime & add to Plan to Watch' },
  { command: 'alerts', description: 'Toggle episode, final, sequel & dub alerts' },
  { command: 'quiet', description: 'Configure quiet hours & timezone' },
  { command: 'digest', description: 'Configure daily or weekly digest' },
  { command: 'status', description: 'Account link & notification settings' },
  { command: 'stop', description: 'Pause Telegram alerts' },
  { command: 'help', description: 'Show available commands' },
];

const DEV_COMMANDS = [
  { command: 'start', description: 'Open Developer Console' },
  { command: 'status', description: 'System & cron health status' },
  { command: 'jobs', description: 'Recent cron & watchdog job runs' },
  { command: 'logs', description: 'Latest 10 error_log entries' },
  { command: 'stats', description: 'Users, linked chats & alert counts' },
  { command: 'animecheck', description: 'Inspect cached anime & dub state' },
  { command: 'testepisode', description: 'Send [TEST] episode alert' },
  { command: 'testfinal', description: 'Send [TEST] final-episode alert' },
  { command: 'testsequel', description: 'Send [TEST] sequel alert' },
  { command: 'testdub', description: 'Send [TEST] dub alert' },
  { command: 'help', description: 'Show dev bot commands' },
];

async function main() {
  const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: webhookUrl,
      secret_token: secret,
      allowed_updates: ['message', 'callback_query'],
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    console.error(`Failed to set ${targetEnv} webhook:`, data);
    process.exit(1);
  }
  console.log(`Telegram ${targetEnv} webhook registered:`, webhookUrl);

  const commands = targetEnv === 'dev' ? DEV_COMMANDS : USER_COMMANDS;
  const devChatId = targetEnv === 'dev' ? process.env.DEV_TELEGRAM_CHAT_ID?.trim() : '';

  if (targetEnv === 'dev' && devChatId) {
    // Clear global default commands on dev bot so non-admin chats see no developer menu
    await fetch(`https://api.telegram.org/bot${token}/setMyCommands`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ commands: [] }),
    });
  }

  const cmdPayload =
    targetEnv === 'dev' && devChatId
      ? { commands, scope: { type: 'chat', chat_id: devChatId } }
      : { commands };

  const cmdRes = await fetch(`https://api.telegram.org/bot${token}/setMyCommands`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cmdPayload),
  });
  const cmdData = await cmdRes.json();
  if (!cmdRes.ok || !cmdData.ok) {
    console.error(`Failed to set ${targetEnv} commands:`, cmdData);
    process.exit(1);
  }
  console.log(`Telegram ${targetEnv} commands registered (${commands.length} commands).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
