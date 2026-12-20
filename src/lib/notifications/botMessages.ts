import {
  escapeTelegramHtml,
  getAppBaseUrl,
  type InlineKeyboardButton,
} from '@/lib/notifications/telegram';

export function getConnectWebsiteUrl(): string {
  return `${getAppBaseUrl()}/profile?tab=settings`;
}

export function buildConnectButtonKeyboard(): InlineKeyboardButton[][] {
  return [[{ text: '🔗 Connect Website Account', url: getConnectWebsiteUrl() }]];
}

export const USER_WELCOME_HTML = [
  '✨ <b>Welcome to Animyx!</b>',
  'Your personal anime notification companion. Never miss an episode again.',
  '',
  '📺 New episode alerts',
  '🏁 Final episode alerts',
  '🔮 Sequel and next-season announcements',
  '🎧 English dub notifications',
  '⏰ Upcoming episode reminders',
  '',
  "Connect your account and I'll watch your lists for you.",
  'Need commands? Send /help',
].join('\n');

export function buildUserConnectedHtml(name: string): string {
  const safeName = escapeTelegramHtml(name.trim() || 'there');
  return [
    "✅ <b>You're connected!</b>",
    `Welcome aboard, ${safeName}. I'll watch your lists and message you here when something happens.`,
    "Try /next to see what's airing soon, or /quiet to set quiet hours.",
  ].join('\n');
}

export function buildUserWelcomeBackHtml(name: string): string {
  const safeName = escapeTelegramHtml(name.trim() || 'there');
  return [
    `👋 <b>Welcome back, ${safeName}!</b>`,
    'Alerts are on. Try /next, /calendar or /watching. /help shows everything.',
  ].join('\n');
}

export const USER_WELCOME_BACK_KEYBOARD: InlineKeyboardButton[][] = [
  [
    { text: 'Next episodes', callback_data: 'cmd:next' },
    { text: 'Calendar', callback_data: 'cmd:calendar' },
    { text: 'Alerts', callback_data: 'cmd:alerts' },
  ],
];

export const USER_LINK_FAILED_HTML = [
  "⚠️ <b>That link didn't work</b>",
  'It may have expired. Tap below to get a fresh one.',
].join('\n');

export const USER_CONNECT_REQUIRED_HTML =
  'Connect your Animyx account first to view your lists and manage alerts.';

export const USER_RANDOM_TEXT_HTML = 'Send /help to see what I can do.';

export function buildUserHelpHtml(isLinked: boolean): string {
  const lines = [
    '<b>Animyx Commands</b>',
    '',
    '<b>Your lists:</b> /watching · /completed · /dubwatch',
    '<b>Schedule:</b> /next · /calendar · /updates',
    '<b>Discover:</b> /search &lt;title&gt;',
    '<b>Settings:</b> /alerts · /quiet · /digest',
    '<b>Account:</b> /status · /stop',
  ];
  if (!isLinked) {
    lines.push('', '<i>Connect your account below to unlock your personal lists and alerts.</i>');
  }
  return lines.join('\n');
}

export function buildDevConsoleHtml(statusLine: string): string {
  return [
    '🛠️ <b>Animyx Developer Console</b>',
    'Private admin monitoring and testing centre.',
    '',
    '• System health and statistics',
    '• Test episode, sequel and dub alerts',
    '• Anime data inspection',
    '• Cron jobs and AniList sync monitoring',
    '• Logs and notification queue',
    '• Automatic watchdog warnings',
    '',
    `<b>Status:</b> ${statusLine}`,
    '/help for commands',
  ].join('\n');
}

export const DEV_CONSOLE_KEYBOARD: InlineKeyboardButton[][] = [
  [
    { text: 'Status', callback_data: 'dev:status' },
    { text: 'Jobs', callback_data: 'dev:jobs' },
    { text: 'Logs', callback_data: 'dev:logs' },
  ],
];

export const DEV_HELP_HTML = [
  '<b>Animyx Dev Bot Commands</b> <i>(Admin only)</i>',
  '',
  '<b>Monitoring:</b> /status · /jobs · /logs · /stats',
  '<b>Inspection:</b> /animecheck &lt;title or id&gt;',
  '<b>Test alerts:</b> /testepisode · /testfinal · /testsequel · /testdub',
].join('\n');
