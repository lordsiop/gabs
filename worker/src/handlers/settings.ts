import type { Env } from '../index';
import { jsonResponse, errorResponse } from '../lib/cors';

// Sensitive keys that must NEVER be returned to frontend
const SENSITIVE_KEYS = new Set(['mp_access_token', 'mp_public_key_secret', 'admin_password']);

// Keys that may be returned even to non-admin callers (public settings)
const PUBLIC_KEYS = new Set([
  'store_name', 'store_open', 'whatsapp', 'phone',
  'pix_name', 'pix_city',
  'delivery_fee_base', 'delivery_radius_km', 'free_delivery_above',
  'store_lat', 'store_lng',
  'loyalty_goal', 'loyalty_gift_desc',
]);

// Whitelist of keys that can be saved via POST /api/settings
const WRITABLE_KEYS = new Set([
  'store_name', 'store_open', 'whatsapp', 'phone',
  'pix_key', 'pix_name', 'pix_city',
  'delivery_fee_base', 'delivery_radius_km', 'free_delivery_above',
  'store_lat', 'store_lng', 'mp_access_token', 'mp_public_key',
  'loyalty_goal', 'loyalty_gift_desc',
]);

export async function getSettings(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const rows = await env.DB.prepare('SELECT key, value FROM settings').all();
  const obj: Record<string, string> = {};

  // Check if request has admin auth
  const authHeader = req.headers.get('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  const secret = (env as any).ADMIN_SECRET as string | undefined;
  const isAdmin = !secret || (token === secret);

  for (const r of rows.results as any[]) {
    const key = r.key as string;
    // Never return sensitive keys even to admin (they can write but not read back MP token)
    if (SENSITIVE_KEYS.has(key)) continue;
    // Non-admin only gets public keys
    if (!isAdmin && !PUBLIC_KEYS.has(key)) continue;
    obj[key] = r.value;
  }

  // Add hasPixKey as a boolean so frontend knows PIX is configured
  const pixKeyRow = await env.DB.prepare("SELECT value FROM settings WHERE key='pix_key'").first() as any;
  obj['has_pix_key'] = pixKeyRow?.value ? '1' : '0';

  return jsonResponse(obj, 200, cors);
}

export async function saveSettings(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const body: Record<string, string> = await req.json();

  // Only write whitelisted keys
  const entries = Object.entries(body).filter(([key]) => WRITABLE_KEYS.has(key));
  if (!entries.length) return jsonResponse({ ok: true, written: 0 }, 200, cors);

  const stmts = entries.map(([key, value]) =>
    env.DB.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
      .bind(key, String(value))
  );
  await env.DB.batch(stmts);

  // Invalidate KV cache for settings
  try {
    await env.CACHE.delete('settings:all');
    await env.CACHE.delete('catalog:all');
  } catch {}

  return jsonResponse({ ok: true, written: entries.length }, 200, cors);
}
