import crypto from 'node:crypto';
export { sendTelegramAlert, escapeTelegramHtml, type AlertType } from './telegram';

export function timingSafeCompare(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
