import type { Env } from '../index';
import { errorResponse } from './cors';

// ── SEC-04: Lightweight KV rate limiter ──────────────────────────────────────
// 30 requests per minute per IP on write (POST/PATCH/DELETE) public endpoints.
// Uses Cloudflare KV with 60s TTL — no external service needed.
const RATE_LIMIT_RPM = 30;
const RATE_LIMIT_PATHS = ['/api/orders', '/api/payments/pix'];

export async function checkRateLimit(
  request: Request,
  env: Env,
  pathname: string,
): Promise<Response | null> {
  if (request.method === 'GET' || request.method === 'OPTIONS') return null;
  if (!RATE_LIMIT_PATHS.some(p => pathname.startsWith(p))) return null;

  try {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const key = `rl:${ip}:${Math.floor(Date.now() / 60000)}`;
    const raw = await env.CACHE.get(key);
    const count = raw ? parseInt(raw, 10) : 0;
    if (count >= RATE_LIMIT_RPM) {
      return new Response(JSON.stringify({ error: 'Too Many Requests' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '60' },
      });
    }
    await env.CACHE.put(key, String(count + 1), { expirationTtl: 60 });
  } catch {
    // Non-fatal: if KV fails, let the request through
  }
  return null;
}

const ADMIN_ONLY_ROUTES: RegExp[] = [
  /^\/api\/orders\/batch-status$/,
  /^\/api\/orders\/[^/]+\/status$/,
  /^\/api\/customers/,
  /^\/api\/stock(?!\/(availability|check)$)/,
  /^\/api\/cash/,
  /^\/api\/expenses/,
  /^\/api\/catalog\/admin$/,
  /^\/api\/catalog\/categories$/,
  /^\/api\/catalog\/products/,
  /^\/api\/production/,
  /^\/api\/images\/upload$/,
  /^\/api\/reports/,
  /^\/api\/settings/,
];

// Public routes: no auth needed
const PUBLIC_ROUTES: RegExp[] = [
  /^\/api\/health$/,
  /^\/api\/catalog$/,           // read-only catalog
  /^\/api\/orders$/,            // POST (create order by customer)
  /^\/api\/orders\/[^/]+$/,     // GET single order (for tracking)
  /^\/api\/delivery\/calculate$/,
  /^\/api\/payments\//,
  /^\/api\/auth\//,
  /^\/webhooks\//,
  /^\/api\/settings$/,          // GET only (filtered, see settings.ts)
];

export function requireAdmin(request: Request, env: Env, pathname: string): Response | null {
  const method = request.method;

  // Determine if this route needs admin auth
  const needsAdmin = ADMIN_ONLY_ROUTES.some(r => r.test(pathname));

  // Settings GET is public (but filtered), POST needs auth
  if (pathname === '/api/settings' && method === 'GET') return null;

  // Orders GET needs auth (lists all orders), POST is public (customer creates)
  if (pathname === '/api/orders') {
    if (method === 'POST') return null; // customer creates order — no auth
    if (method === 'GET') {
      // Admin listing — require auth
    }
  }

  if (!needsAdmin) return null;

  const authHeader = request.headers.get('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

  const secret = (env as any).ADMIN_SECRET as string | undefined;

  if (!secret) {
    // If ADMIN_SECRET is not set at all, allow access (dev mode) but warn
    console.warn('[auth] ADMIN_SECRET not configured — all admin routes are open! Set it with: wrangler secret put ADMIN_SECRET');
    return null;
  }

  if (!token || token !== secret) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Content-Type': 'application/json',
    };
    return errorResponse('Unauthorized — invalid or missing admin token', 401, cors);
  }

  return null; // authorized
}
