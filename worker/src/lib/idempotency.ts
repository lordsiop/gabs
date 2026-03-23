import { D1Database } from '@cloudflare/workers-types';

/** Check or insert an idempotency key. Returns true if it already existed (duplicate). */
export async function checkIdempotency(db: D1Database, key: string): Promise<boolean> {
    const existing = await db
        .prepare('SELECT key FROM idempotency_keys WHERE key = ?')
        .bind(key)
        .first();
    if (existing) return true;
    await db
        .prepare('INSERT INTO idempotency_keys (key, created_at) VALUES (?, ?)')
        .bind(key, new Date().toISOString())
        .run();
    return false;
}

/** Generate a random ID (URL-safe, 12 chars) */
export function generateId(prefix = ''): string {
    const arr = new Uint8Array(9);
    crypto.getRandomValues(arr);
    const id = Array.from(arr)
        .map((b) => b.toString(36).padStart(2, '0'))
        .join('')
        .slice(0, 12);
    return prefix ? `${prefix}_${id}` : id;
}
