/**
 * Generates fresh VAPID keys and random secrets to stdout ONLY.
 * Never redirect output to a tracked file.
 *
 * NOTE: Any keys previously committed in git history (e.g. legacy-v1)
 * are compromised/dead and MUST NOT be reused.
 */
const webpush = require('web-push');
const crypto = require('crypto');

function main() {
  const vapid = webpush.generateVAPIDKeys();
  const adminKey = crypto.randomBytes(32).toString('hex');
  const webhookSecret = crypto.randomBytes(32).toString('hex');

  console.log('NOTE: Never commit these values. Old keys in git history are dead—do not reuse them.\n');
  console.log('VAPID_PUBLIC_KEY=' + vapid.publicKey);
  console.log('VAPID_PRIVATE_KEY=' + vapid.privateKey);
  console.log('ADMIN_SCAN_KEY=' + adminKey);
  console.log('TELEGRAM_WEBHOOK_SECRET=' + webhookSecret);
}

main();
