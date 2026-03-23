import type { Env } from '../index';
import { jsonResponse, errorResponse } from '../lib/cors';

function newId() {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 16);
}

function parseItems(raw: string | any[]): any[] {
  if (Array.isArray(raw)) return raw;
  try { return JSON.parse(raw as string); } catch { return []; }
}

// Fire-and-forget — never throws, never blocks
async function logEvent(env: Env, orderId: string, status: string) {
  try {
    await env.DB.prepare(
      'INSERT INTO order_events (id, order_id, status) VALUES (?, ?, ?)'
    ).bind(newId(), orderId, status).run();
  } catch { /* table may not exist yet — non-fatal */ }
}

// Upsert identity only — stats are always derived via JOIN in listCustomers
async function syncCustomer(
  env: Env,
  data: { name: string; phone?: string; email?: string; address?: string }
) {
  if (!data.phone && !data.email) return;
  const existing: any = data.phone
    ? await env.DB.prepare('SELECT id FROM customers WHERE phone=? LIMIT 1').bind(data.phone).first()
    : await env.DB.prepare('SELECT id FROM customers WHERE email=? LIMIT 1').bind(data.email).first();

  if (existing) {
    await env.DB.prepare(`
      UPDATE customers
      SET name   = COALESCE(NULLIF(?, ''), name),
          email  = COALESCE(NULLIF(?, ''), email),
          address = COALESCE(NULLIF(?, ''), address),
          updated_at = datetime('now', '-3 hours')
      WHERE id = ?
    `).bind(data.name, data.email ?? '', data.address ?? '', existing.id).run();
  } else {
    await env.DB.prepare(`
      INSERT INTO customers (id, name, phone, email, address, source, created_at)
      VALUES (?, ?, ?, ?, ?, 'checkout', datetime('now', '-3 hours'))
    `).bind(newId(), data.name, data.phone ?? null, data.email ?? null, data.address ?? null).run();
  }
}

// ─── GET /api/orders ─────────────────────────────────────────────
export async function listOrders(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const url    = new URL(req.url);
  const date   = url.searchParams.get('date');
  const status = url.searchParams.get('status');
  const phone  = url.searchParams.get('phone');
  const customerId = url.searchParams.get('customer_id');

  let sql = 'SELECT * FROM orders WHERE 1=1';
  const binds: any[] = [];

  if (date)   { sql += ' AND date = ?';            binds.push(date); }
  if (status) { sql += ' AND status = ?';          binds.push(status); }
  if (phone)  { sql += ' AND customer_phone = ?';  binds.push(phone); }
  if (customerId) { sql += ' AND customer_id = ?';  binds.push(customerId); }

  sql += ' ORDER BY created_at DESC LIMIT 500';

  const rows = await env.DB.prepare(sql).bind(...binds).all();
  const orders = (rows.results as any[]).map(o => ({
    ...o,
    items: parseItems(o.items),
    amount: o.amount_cents / 100,
  }));
  return jsonResponse(orders, 200, cors);
}

// ─── GET /api/orders/:id ─────────────────────────────────────────
export async function getOrder(
  _req: Request, env: Env, cors: Record<string, string>, id: string
): Promise<Response> {
  const row = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(id).first() as any;
  if (!row) return errorResponse('Order not found', 404, cors);
  return jsonResponse({ ...row, items: parseItems(row.items), amount: row.amount_cents / 100 }, 200, cors);
}

// ─── POST /api/orders ────────────────────────────────────────────
export async function createOrder(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const body: any = await req.json();

  const {
    customer_name, customer_phone, customer_email,
    address, delivery_type = 'delivery',
    items = [], notes,
    subtotal_cents = 0, delivery_fee_cents = 0, delivery_cents = 0,
    amount_cents: client_amount_cents,
    payment_method,
    idempotency_key,
  } = body;

  if (!customer_name) return errorResponse('customer_name required', 400, cors);
  if (!items.length)  return errorResponse('items required', 400, cors);

  if (idempotency_key) {
    try {
      const cached = await env.CACHE.get(`idemp_order:${idempotency_key}`);
      if (cached) return jsonResponse(JSON.parse(cached), 200, cors);
    } catch {}
  }

  const final_delivery_cents = delivery_fee_cents || delivery_cents || 0;
  const amount_cents = client_amount_cents || (subtotal_cents + final_delivery_cents);
  const id    = newId();

  // SEC-01: Resolve authenticated customer
  let customerId: string | null = null;
  const authHeader = req.headers.get('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    customerId = await env.CACHE.get(`session:${token}`);
  }

  // BRT timezone fallback
  const d = new Date(); d.setHours(d.getHours() - 3);
  const today = d.toISOString().slice(0, 10);

  try {
    // ---- ESTOQUE CHECK ----
    const itemsInStock = await env.DB.prepare(
      `SELECT id, name, quantity FROM stock WHERE id IN (${items.map(() => '?').join(',')})`
    ).bind(...items.map((i: any) => i.id)).all();

    const stockMap = new Map(itemsInStock.results.map((r: any) => [r.id, r]));
    const outOfStockItems = [];
    
    for (const item of items) {
      const stockRow = stockMap.get(item.id);
      if (!stockRow) continue; // não controlado
      if ((stockRow as any).quantity < item.quantity) {
        outOfStockItems.push({
          name: item.name,
          requested: item.quantity,
          available: (stockRow as any).quantity
        });
      }
    }

    if (outOfStockItems.length > 0) {
      // Usando jsonResponse porque errorResponse de lib/cors.ts não passa body details
      return new Response(JSON.stringify({ error: 'OUT_OF_STOCK', items: outOfStockItems }), {
        status: 409,
        headers: { 'Content-Type': 'application/json', ...cors }
      });
    }

    const deductStmts = items.map((item: any) => {
      if (stockMap.has(item.id)) {
        return env.DB.prepare(`UPDATE stock SET quantity = quantity - ?, updated_at=datetime('now', '-3 hours') WHERE id = ?`).bind(item.quantity, item.id);
      }
      return null;
    }).filter(Boolean);

    const insertOrderStmt = env.DB.prepare(`
      INSERT INTO orders
        (id, customer_id, customer_name, customer_phone, customer_email, address,
         delivery_type, items, notes,
         subtotal_cents, delivery_cents, amount_cents,
         payment_method, status, date, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'CREATED',?,datetime('now', '-3 hours'),datetime('now', '-3 hours'))
    `).bind(
      id, customerId, customer_name, customer_phone ?? null, customer_email ?? null,
      address ?? null, delivery_type,
      JSON.stringify(items), notes ?? null,
      subtotal_cents, final_delivery_cents, amount_cents,
      payment_method ?? null, today
    );

    await env.DB.batch([...deductStmts, insertOrderStmt]);

    // Log event — non-fatal
    logEvent(env, id, 'CREATED');

    // Sync customer identity — fire-and-forget, never blocks
    syncCustomer(env, {
      name: customer_name, phone: customer_phone,
      email: customer_email, address,
    }).catch(() => {/* non-fatal */});

    const resPayload = { id, status: 'CREATED', amount_cents };

    if (idempotency_key) {
      try { await env.CACHE.put(`idemp_order:${idempotency_key}`, JSON.stringify(resPayload), { expirationTtl: 86400 }); } catch {}
    }

    return jsonResponse(resPayload, 201, cors);
  } catch (err: any) {
    return errorResponse(`Failed to create order: ${err.message}`, 500, cors);
  }
}

// ─── PATCH /api/orders/:id/status ────────────────────────────────
export async function updateOrderStatus(
  req: Request, env: Env, cors: Record<string, string>, id: string
): Promise<Response> {
  const { status }: any = await req.json();
  if (!status) return errorResponse('status required', 400, cors);

  const normalized = status.toUpperCase()
    .replace('COMPLETED', 'DELIVERED')
    .replace('CANCELLED', 'CANCELED');

  await env.DB.prepare(
    `UPDATE orders SET status=?, updated_at=datetime('now', '-3 hours') WHERE id=?`
  ).bind(normalized, id).run();

  logEvent(env, id, normalized);

  if (normalized === 'DELIVERED') {
    try {
      const order = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(id).first() as any;
      if (order) {
        // Create cash entry for the Caixa/Reports tabs
        await env.DB.prepare(`
          INSERT INTO cash_entries (id, type, description, amount_cents, category, payment_method, date)
          VALUES (?, 'IN', ?, ?, 'vendas', ?, date('now', '-3 hours'))
        `).bind(
          newId(),
          `Pedido #${id.slice(-6).toUpperCase()} - ${order.customer_name}`,
          order.amount_cents,
          order.payment_method ?? 'PIX'
        ).run();
        // Note: customer total_orders and total_spent_cents are computed live
        // via the JOIN in listCustomers() — no need to maintain redundant counters here.
      }
    } catch (e: any) {
      console.warn('[updateOrderStatus] post-delivery actions skipped:', e?.message);
    }
  }

  return jsonResponse({ ok: true, status: normalized }, 200, cors);
}

// ─── PATCH /api/orders/batch-status ──────────────────────────────
export async function batchUpdateStatus(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const { ids, status }: any = await req.json();
  if (!ids?.length || !status) return errorResponse('ids and status required', 400, cors);

  const normalized = (status as string).toUpperCase();

  const stmts = (ids as string[]).flatMap(id => [
    env.DB.prepare(`UPDATE orders SET status=?, updated_at=datetime('now', '-3 hours') WHERE id=?`).bind(normalized, id),
    env.DB.prepare('INSERT OR IGNORE INTO order_events (id, order_id, status) VALUES (?, ?, ?)').bind(newId(), id, normalized),
  ]);
  await env.DB.batch(stmts);

  // Create cash entries for each DELIVERED order
  if (normalized === 'DELIVERED') {
    try {
      const placeholders = ids.map(() => '?').join(',');
      const orders = await env.DB.prepare(
        `SELECT * FROM orders WHERE id IN (${placeholders})`
      ).bind(...ids).all();

      const cashStmts = (orders.results as any[]).map(order =>
        env.DB.prepare(`
          INSERT INTO cash_entries (id, type, description, amount_cents, category, payment_method, date)
          VALUES (?, 'IN', ?, ?, 'vendas', ?, date('now', '-3 hours'))
        `).bind(
          newId(),
          `Pedido #${(order as any).id.slice(-6).toUpperCase()} - ${(order as any).customer_name}`,
          (order as any).amount_cents,
          (order as any).payment_method ?? 'PIX'
        )
      );
      if (cashStmts.length) await env.DB.batch(cashStmts);
    } catch (e: any) {
      console.warn('[batchUpdateStatus] cash entries skipped:', e?.message);
    }
  }

  return jsonResponse({ ok: true, updated: ids.length }, 200, cors);
}
