import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getSupabaseAdmin } from './_lib/supabaseAdmin.js';

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  const timestamp = new Date().toISOString();

  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from('airing_schedule_cache')
      .select('mal_id', { count: 'exact', head: true })
      .limit(1);

    if (error) {
      return res.status(500).json({ ok: false, db: 'error', timestamp });
    }

    return res.status(200).json({ ok: true, db: 'connected', timestamp });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Health check failed';
    return res.status(500).json({ ok: false, error: message, timestamp });
  }
}
