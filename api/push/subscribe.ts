import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuthUser } from '../_lib/auth.js';
import { getSupabaseAdmin } from '../_lib/supabaseAdmin.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const user = await requireAuthUser(req);
  if (!user) return res.status(401).json({ error: 'Unauthorized' });

  const supabase = getSupabaseAdmin();

  if (req.method === 'POST') {
    const subscription = req.body?.subscription as
      | { endpoint?: string; keys?: { p256dh?: string; auth?: string } }
      | undefined;

    if (!subscription?.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) {
      return res.status(400).json({ error: 'Invalid push subscription payload' });
    }

    const { error } = await supabase.from('push_subscriptions').upsert(
      {
        user_id: user.id,
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
      },
      { onConflict: 'endpoint' },
    );

    if (error) return res.status(500).json({ error: 'Failed to save subscription' });
    return res.status(201).json({ ok: true });
  }

  if (req.method === 'DELETE') {
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : '';
    const query = supabase.from('push_subscriptions').delete().eq('user_id', user.id);
    const { error } = endpoint ? await query.eq('endpoint', endpoint) : await query;
    if (error) return res.status(500).json({ error: 'Failed to unsubscribe' });
    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
