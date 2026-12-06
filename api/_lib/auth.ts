import crypto from 'node:crypto';
import type { VercelRequest } from '@vercel/node';
import { getSupabaseAdmin } from './supabaseAdmin.js';

export interface AuthUser {
  id: string;
  email: string | null;
}

export async function requireAuthUser(req: VercelRequest): Promise<AuthUser | null> {
  const header = String(req.headers.authorization || '');
  const [scheme, token] = header.trim().split(/\s+/);
  if (!/^Bearer$/i.test(scheme || '') || !token) return null;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return null;

  return {
    id: data.user.id,
    email: data.user.email ?? null,
  };
}

export function isAdminKeyValid(req: VercelRequest): boolean {
  const configured = String(process.env.ADMIN_SCAN_KEY || '').trim();
  const provided = String(req.headers['x-admin-key'] || '').trim();
  if (!configured || !provided || configured.length !== provided.length) return false;
  return crypto.timingSafeEqual(Buffer.from(configured), Buffer.from(provided));
}
