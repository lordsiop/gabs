import type { Env } from '../index';
import { jsonResponse, errorResponse } from '../lib/cors';

/**
 * Hash a password using PBKDF2 with Web Crypto API.
 */
async function hashPassword(password: string): Promise<string> {
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits', 'deriveKey']
  );
  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt,
      iterations: 100000,
      hash: 'SHA-256'
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
  const exportedKey = await crypto.subtle.exportKey('raw', key);
  const hashArr = new Uint8Array(exportedKey as ArrayBuffer);
  const saltHex = Array.from(salt).map(b => b.toString(16).padStart(2, '0')).join('');
  const hashHex = Array.from(hashArr).map(b => b.toString(16).padStart(2, '0')).join('');
  return `pbkdf2:${saltHex}:${hashHex}`;
}

/**
 * Verify a password against a PBKDF2 hash.
 */
async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash.startsWith('pbkdf2:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const saltHex = parts[1];
  const hashHex = parts[2];

  const salt = new Uint8Array(saltHex.match(/.{1,2}/g)!.map(byte => parseInt(byte, 16)));
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits', 'deriveKey']
  );
  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt,
      iterations: 100000,
      hash: 'SHA-256'
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
  const exportedKey = await crypto.subtle.exportKey('raw', key);
  const hashArr = new Uint8Array(exportedKey as ArrayBuffer);
  const newHashHex = Array.from(hashArr).map(b => b.toString(16).padStart(2, '0')).join('');
  return newHashHex === hashHex;
}

/**
 * Simple token generation (UUID).
 */
function generateToken(): string {
  return crypto.randomUUID();
}


/**
 * POST /api/auth/register
 */
export async function register(request: Request, env: Env, cors: Record<string, string>) {
  try {
    const data: any = await request.json();
    const { name, email, password, phone, birthday } = data;

    if (!name || !email || !password || !phone) {
      return errorResponse('Missing required fields (name, email, password, phone)', 400, cors);
    }

    if (password.length < 6) {
      return errorResponse('Password must be at least 6 characters', 400, cors);
    }

    const passwordHash = await hashPassword(password);
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 16);

    // Check if user already exists with this email or phone
    const existing = await env.DB.prepare('SELECT id FROM customers WHERE email = ? OR phone = ?')
      .bind(email, phone)
      .first();

    if (existing) {
      // If user exists, we update their password/name but they should probably just login
      // However, the checkout flow might "re-register" them. Let's update.
      await env.DB.prepare(
        'UPDATE customers SET name = ?, phone = ?, email = ?, password_hash = ?, birthday = ?, updated_at = datetime("now") WHERE id = ?'
      )
        .bind(name, phone, email, passwordHash, birthday || null, existing.id)
        .run();

      const token = generateToken();
      // Store session in KV for 24h
      await env.CACHE.put(`session:${token}`, String(existing.id), { expirationTtl: 86400 });

      return jsonResponse({
        id: existing.id,
        token,
        user: { id: existing.id, name, email, phone, birthday }
      }, 200, cors);
    }

    // New user
    await env.DB.prepare(
      'INSERT INTO customers (id, name, email, phone, birthday, password_hash, photo_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, datetime("now"), datetime("now"))'
    )
      .bind(id, name, email, phone, birthday || null, passwordHash, data.photo_url || null)
      .run();

    const token = generateToken();
    await env.CACHE.put(`session:${token}`, id, { expirationTtl: 86400 });

    return jsonResponse({
      id,
      token,
      user: { id, name, email, phone, birthday, photo_url: data.photo_url || null }
    }, 201, cors);

  } catch (err: any) {
    console.error('[auth] register error:', err);
    return errorResponse('Registration failed', 500, cors);
  }
}

/**
 * POST /api/auth/login
 */
export async function login(request: Request, env: Env, cors: Record<string, string>) {
  try {
    const data: any = await request.json();
    const { email, password } = data;

    if (!email || !password) {
      return errorResponse('Missing email or password', 400, cors);
    }

    const customer: any = await env.DB.prepare('SELECT * FROM customers WHERE email = ?')
      .bind(email)
      .first();

    if (!customer || !customer.password_hash || customer.password_hash === '') {
      return errorResponse('Invalid email or password', 401, cors);
    }

    const valid = await verifyPassword(password, customer.password_hash);
    if (!valid) {
      return errorResponse('Invalid email or password', 401, cors);
    }

    const token = generateToken();
    await env.CACHE.put(`session:${token}`, customer.id, { expirationTtl: 86400 });

    return jsonResponse({
      token,
      user: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        birthday: customer.birthday,
        photo_url: customer.photo_url
      }
    }, 200, cors);

  } catch (err: any) {
    console.error('[auth] login error:', err);
    return errorResponse('Login failed', 500, cors);
  }
}

/**
 * GET /api/auth/me
 */
export async function me(request: Request, env: Env, cors: Record<string, string>) {
  try {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return errorResponse('Unauthorized', 401, cors);
    }
    const token = authHeader.split(' ')[1];

    // Check session
    const customerId = await env.CACHE.get(`session:${token}`);
    if (!customerId) {
      return errorResponse('Session expired', 401, cors);
    }

    // Get customer data
    const customer: any = await env.DB.prepare('SELECT id, name, email, phone, birthday, photo_url, total_orders, total_spent_cents FROM customers WHERE id = ?')
      .bind(customerId)
      .first();

    if (!customer) {
      return errorResponse('User not found', 404, cors);
    }

    // Get loyalty settings
    const settingsRows = await env.DB.prepare('SELECT key, value FROM settings WHERE key IN ("loyalty_goal", "loyalty_gift_desc")').all();
    const settings = (settingsRows.results as any[]).reduce((acc: any, row: any) => {
      acc[row.key] = row.value;
      return acc;
    }, {});

    return jsonResponse({
      user: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        birthday: customer.birthday,
        photo_url: customer.photo_url,
        total_orders: customer.total_orders,
        total_spent_cents: customer.total_spent_cents
      },
      loyalty: {
        goal: parseInt(settings.loyalty_goal || '10', 10),
        gift_desc: settings.loyalty_gift_desc || 'Brinde surpresa!'
      }
    }, 200, cors);

  } catch (err: any) {
    console.error('[auth] me error:', err);
    return errorResponse('Failed to fetch profile', 500, cors);
  }
}

