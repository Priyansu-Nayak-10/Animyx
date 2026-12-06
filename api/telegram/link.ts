import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuthUser } from '../_lib/auth.js';
import { getSupabaseAdmin } from '../_lib/supabaseAdmin.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await requireAuthUser(req);
  if (!user) return res.status(401).json({ error: 'Unauthorized' });

  const botUsername = process.env.TELEGRAM_BOT_USERNAME?.trim() || 'AnimyxBot';
  const token = crypto.randomBytes(16).toString('hex');
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('telegram_link_tokens').insert({
    token,
    user_id: user.id,
    expires_at: expiresAt,
  });

  if (error) {
    return res.status(500).json({ error: 'Failed to create Telegram link token' });
  }

  return res.status(200).json({
    url: `https://t.me/${botUsername}?start=${token}`,
    expiresAt,
  });
}
