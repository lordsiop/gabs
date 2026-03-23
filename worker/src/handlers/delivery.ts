import type { Env } from '../index';
import { jsonResponse, errorResponse } from '../lib/cors';

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function getStoreConfig(env: Env): Promise<Record<string, number>> {
  // Try KV cache first
  const CACHE_KEY = 'settings:delivery';
  try {
    const cached = await env.CACHE.get(CACHE_KEY);
    if (cached) return JSON.parse(cached);
  } catch {}

  const rows = await env.DB.prepare(
    `SELECT key, value FROM settings
     WHERE key IN ('store_lat','store_lng','delivery_fee_base','delivery_radius_km','free_delivery_above')`
  ).all();

  const cfg: Record<string, number> = {};
  for (const r of rows.results as any[]) cfg[(r as any).key] = parseFloat((r as any).value);

  // Cache for 10 minutes
  try {
    await env.CACHE.put(CACHE_KEY, JSON.stringify(cfg), { expirationTtl: 600 });
  } catch {}

  return cfg;
}

export async function calculateDelivery(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const { lat, lng }: any = await req.json();
  if (!lat || !lng) return errorResponse('lat and lng required', 400, cors);

  const cfg = await getStoreConfig(env);

  const storeLat  = cfg['store_lat'];
  const storeLng  = cfg['store_lng'];
  const feeBase   = cfg['delivery_fee_base']    ?? 5;
  const radiusKm  = cfg['delivery_radius_km']   ?? 10;
  const freeAbove = cfg['free_delivery_above']  ?? 80;

  // BUG-06 fix: if store coordinates not configured, return error instead of using random defaults
  if (!storeLat || !storeLng) {
    return errorResponse(
      'Localização da loja não configurada. Acesse Admin → Config → Entrega e preencha a latitude e longitude da loja.',
      503, cors
    );
  }

  const dist = haversineKm(storeLat, storeLng, lat, lng);

  if (dist > radiusKm) {
    return errorResponse(
      `Fora da área de entrega (máx ${radiusKm} km, você está a ${dist.toFixed(1)} km)`,
      422, cors
    );
  }

  const extra = Math.max(0, dist - 2);
  const fee   = parseFloat((feeBase + extra * 1.0).toFixed(2));

  return jsonResponse({
    distance:            parseFloat(dist.toFixed(1)),
    fee:                 parseFloat(fee.toFixed(2)),
    fee_cents:           Math.round(fee * 100),
    free_delivery_above: freeAbove,
  }, 200, cors);
}
