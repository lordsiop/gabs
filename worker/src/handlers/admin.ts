import type { Env } from '../index';
import { jsonResponse, errorResponse } from '../lib/cors';

function newId() {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 16);
}

// ════════════════════════════════════════════════════════════════
// CUSTOMERS — stats always derived live from orders (source of truth)
// ════════════════════════════════════════════════════════════════
export async function listCustomers(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const q = new URL(req.url).searchParams.get('q') ?? '';

  const searchFilter = q
    ? `AND (o.customer_name LIKE ? OR o.customer_phone LIKE ? OR o.customer_email LIKE ?
           OR c.name LIKE ? OR c.email LIKE ?)`
    : '';
  const like = `%${q}%`;
  const binds = q ? [like, like, like, like, like] : [];

  const sql = `
    SELECT
      COALESCE(c.id, 'guest_' || COALESCE(o.customer_phone, MIN(o.id)))  AS id,
      COALESCE(c.name, MAX(o.customer_name))                              AS name,
      COALESCE(c.phone, o.customer_phone)                                 AS phone,
      COALESCE(c.email, MAX(o.customer_email))                            AS email,
      c.cpf,
      COALESCE(c.address, MAX(o.address))                                 AS address,
      c.notes,
      CASE WHEN c.id IS NOT NULL THEN 'account' ELSE 'guest' END          AS source,
      COUNT(o.id)                                                          AS total_orders,
      SUM(CASE WHEN o.status != 'CANCELED' THEN o.amount_cents ELSE 0 END) AS total_spent_cents,
      MAX(o.created_at)                                                    AS last_order_at,
      (
        SELECT o2.id FROM orders o2
        WHERE o2.customer_phone = COALESCE(c.phone, o.customer_phone)
        ORDER BY o2.created_at DESC LIMIT 1
      )                                                                    AS last_order_id,
      CASE WHEN c.id IS NOT NULL THEN 1 ELSE 0 END                        AS has_account,
      COALESCE(c.created_at, MIN(o.created_at))                           AS created_at
    FROM orders o
    LEFT JOIN customers c ON c.phone = o.customer_phone
    WHERE 1=1 ${searchFilter}
    GROUP BY COALESCE(c.phone, o.customer_phone)
    ORDER BY total_orders DESC, last_order_at DESC
    LIMIT 200
  `;

  const rows = await env.DB.prepare(sql).bind(...binds).all();
  return jsonResponse(rows.results, 200, cors);
}

export async function upsertCustomer(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const body: any = await req.json();
  if (!body.name) return errorResponse('name required', 400, cors);

  if (body.id && !body.id.startsWith('guest_')) {
    await env.DB.prepare(`
      UPDATE customers
      SET name=?, phone=?, email=?, cpf=?, address=?, notes=?, updated_at=datetime('now', '-3 hours')
      WHERE id=?
    `).bind(
      body.name, body.phone ?? null, body.email ?? null,
      body.cpf ?? null, body.address ?? null, body.notes ?? null,
      body.id
    ).run();
    return jsonResponse({ id: body.id }, 200, cors);
  }

  // New customer (or guest being promoted to a real row)
  const id = newId();
  await env.DB.prepare(`
    INSERT INTO customers (id, name, phone, email, cpf, address, notes, source, created_at)
    VALUES (?,?,?,?,?,?,?,?,datetime('now', '-3 hours'))
    ON CONFLICT(phone) DO UPDATE SET
      name    = COALESCE(NULLIF(excluded.name, ''), customers.name),
      email   = COALESCE(NULLIF(excluded.email, ''), customers.email),
      address = COALESCE(NULLIF(excluded.address, ''), customers.address),
      notes   = COALESCE(NULLIF(excluded.notes, ''), customers.notes),
      updated_at = datetime('now', '-3 hours')
  `).bind(
    id, body.name, body.phone ?? null, body.email ?? null,
    body.cpf ?? null, body.address ?? null, body.notes ?? null,
    body.source ?? 'web'
  ).run();
  return jsonResponse({ id }, 201, cors);
}

// ════════════════════════════════════════════════════════════════
// STOCK
// ════════════════════════════════════════════════════════════════
export async function listStock(
  _req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const rows = await env.DB.prepare('SELECT * FROM stock ORDER BY category, name').all();
  return jsonResponse(rows.results, 200, cors);
}

export async function upsertStock(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const body: any = await req.json();
  if (!body.name) return errorResponse('name required', 400, cors);
  const costPriceCents = Math.round(parseFloat(body.cost_price ?? 0) * 100);

  if (body.id) {
    await env.DB.prepare(`
      UPDATE stock
      SET name=?, category=?, unit=?, quantity=?, min_quantity=?,
          cost_price=?, updated_at=datetime('now', '-3 hours')
      WHERE id=?
    `).bind(
      body.name, body.category ?? null, body.unit ?? 'un',
      body.quantity ?? 0, body.min_quantity ?? 0,
      costPriceCents, body.id
    ).run();
    return jsonResponse({ id: body.id }, 200, cors);
  }

  const id = newId();
  await env.DB.prepare(`
    INSERT INTO stock (id, name, category, unit, quantity, min_quantity, cost_price, created_at)
    VALUES (?,?,?,?,?,?,?,datetime('now', '-3 hours'))
  `).bind(
    id, body.name, body.category ?? null, body.unit ?? 'un',
    body.quantity ?? 0, body.min_quantity ?? 0, costPriceCents
  ).run();
  return jsonResponse({ id }, 201, cors);
}

export async function deductStock(
  req: Request, env: Env, cors: Record<string, string>, id: string
): Promise<Response> {
  const { quantity }: any = await req.json();
  await env.DB.prepare(`
    UPDATE stock SET quantity = MAX(0, quantity - ?), updated_at=datetime('now', '-3 hours') WHERE id=?
  `).bind(quantity, id).run();
  return jsonResponse({ ok: true }, 200, cors);
}

export async function getStockAvailability(
  _req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  // Returns id as product_id so frontend map works
  const rows = await env.DB.prepare('SELECT id, quantity FROM stock').all();
  const results = (rows.results as any[]).map(r => ({
    product_id: r.id,
    available_qty: r.quantity
  }));
  return jsonResponse(results, 200, cors);
}

export async function checkStockItem(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const body: any = await req.json();
  const { product_id, qty } = body;
  
  if (!product_id || typeof qty !== 'number') {
    return errorResponse('product_id and qty are required', 400, cors);
  }

  const row = await env.DB.prepare('SELECT quantity FROM stock WHERE id=?').bind(product_id).first() as any;
  if (!row) {
    // Produto sem controle de estoque -> OK
    return jsonResponse({ product_id, available_qty: qty, ok: true }, 200, cors);
  }

  return jsonResponse({ 
    product_id, 
    available_qty: row.quantity, 
    ok: row.quantity >= qty 
  }, 200, cors);
}

// ════════════════════════════════════════════════════════════════
// CASH
// ════════════════════════════════════════════════════════════════
export async function listCash(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const url = new URL(req.url);
  const date = url.searchParams.get('date');
  const start = url.searchParams.get('start');
  const end = url.searchParams.get('end');

  let sql = 'SELECT * FROM cash_entries WHERE 1=1';
  const binds: any[] = [];
  if (date) { sql += ' AND date=?'; binds.push(date); }
  if (start) { sql += ' AND date>=?'; binds.push(start); }
  if (end) { sql += ' AND date<=?'; binds.push(end); }
  sql += ' ORDER BY date DESC, created_at DESC LIMIT 500';

  const rows = await env.DB.prepare(sql).bind(...binds).all();
  return jsonResponse(rows.results, 200, cors);
}

export async function addCashEntry(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const body: any = await req.json();
  const id = newId();
  await env.DB.prepare(`
    INSERT INTO cash_entries (id, type, description, amount_cents, category, payment_method, date, created_at)
    VALUES (?,?,?,?,?,?,?,datetime('now', '-3 hours'))
  `).bind(
    id, body.type ?? 'IN', body.description ?? '',
    Math.round(parseFloat(body.amount ?? 0) * 100), body.category ?? 'outros',
    body.payment_method ?? null,
    body.date ?? new Date().toISOString().slice(0, 10)
  ).run();
  return jsonResponse({ id }, 201, cors);
}

export async function deleteCashEntry(
  req: Request, env: Env, cors: Record<string, string>, id: string
): Promise<Response> {
  await env.DB.prepare('DELETE FROM cash_entries WHERE id=?').bind(id).run();
  return jsonResponse({ ok: true }, 200, cors);
}

// ════════════════════════════════════════════════════════════════
// EXPENSES
// ════════════════════════════════════════════════════════════════
// ════════════════════════════════════════════════════════════════
// EXPENSES — substitua as 3 funções no seu handlers/admin.ts
// ════════════════════════════════════════════════════════════════

export async function listExpenses(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const paid = new URL(req.url).searchParams.get('paid');
  let sql = 'SELECT * FROM expenses WHERE 1=1';
  const binds: any[] = [];
  if (paid !== null) { sql += ' AND is_paid=?'; binds.push(paid === 'true' ? 1 : 0); }
  sql += ' ORDER BY is_paid ASC, due_date ASC, created_at DESC LIMIT 200';

  const rows = await env.DB.prepare(sql).bind(...binds).all();

  // Normaliza amount_cents → amount (float) para o frontend não precisar saber
  // da convenção de centavos — evita o bug do markPaid enviando NaN
  const results = (rows.results as any[]).map(r => ({
    ...r,
    amount: (r.amount_cents ?? 0) / 100,   // campo conveniente para o frontend
    is_paid: r.is_paid === 1 || r.is_paid === true, // normaliza 0/1 → boolean
  }));

  return jsonResponse(results, 200, cors);
}

export async function upsertExpense(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const body: any = await req.json();
  if (!body.description) return errorResponse('description required', 400, cors);

  // Aceita tanto amount (float) quanto amount_cents (int) do body
  let amount_cents: number;
  if (body.amount_cents != null) {
    amount_cents = Math.round(Number(body.amount_cents));
  } else {
    const parsed = parseFloat(String(body.amount ?? '0'));
    amount_cents = isNaN(parsed) ? 0 : Math.round(parsed * 100);
  }

  const isPaid = body.is_paid ? 1 : 0;
  const paidAt = body.paid_at
    ? String(body.paid_at).slice(0, 10)          // garante só YYYY-MM-DD
    : (isPaid ? new Date().toISOString().slice(0, 10) : null);

  // due_day: aceita string ou number; vazio/null → null
  const dueDay = (body.due_day !== '' && body.due_day != null)
    ? parseInt(String(body.due_day), 10) || null
    : null;

  // due_date: string vazia vira null (evita string '' no SQLite)
  const dueDate = body.due_date || null;

  const notes = body.notes ? String(body.notes).trim() || null : null;

  const category = body.category ? String(body.category).trim() || null : null;

  if (body.id) {
    await env.DB.prepare(`
      UPDATE expenses
      SET description=?, amount_cents=?, type=?, due_day=?, due_date=?,
          notes=?, is_paid=?, paid_at=?, category=?, updated_at=datetime('now','-3 hours')
      WHERE id=?
    `).bind(
      body.description, amount_cents, body.type ?? 'FIXED',
      dueDay, dueDate, notes, isPaid, paidAt, category, body.id
    ).run();
    return jsonResponse({ id: body.id }, 200, cors);
  }

  const id = newId();
  await env.DB.prepare(`
  INSERT INTO expenses
    (id, description, amount_cents, type, due_day, due_date,
     notes, is_paid, paid_at, category, created_at, updated_at)
  VALUES (?,?,?,?,?,?,?,?,?,?,datetime('now','-3 hours'),datetime('now','-3 hours'))
`).bind(
    id, body.description, amount_cents, body.type ?? 'FIXED',
    dueDay, dueDate, notes, isPaid, paidAt, category
  ).run();
  return jsonResponse({ id }, 201, cors);
}

export async function getReportSummary(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const url = new URL(req.url);
  const start = url.searchParams.get('start') ?? new Date().toISOString().slice(0, 10);
  const end = url.searchParams.get('end') ?? start;

  const [revenue, expensesData, orders] = await Promise.all([
    env.DB.prepare(`
      SELECT COALESCE(SUM(amount_cents), 0) AS total
      FROM cash_entries WHERE type='IN' AND date>=? AND date<=?
    `).bind(start, end).first() as Promise<any>,

    // BUG FIX: despesas fixas têm due_date=null e eram ignoradas.
    // Agora conta despesas pagas (paid_at) dentro do período
    // OU despesas fixas cujo due_day caiu dentro do mês do período.
    env.DB.prepare(`
      SELECT COALESCE(SUM(amount_cents), 0) AS total
      FROM expenses
      WHERE is_paid=1
        AND (
          -- Despesas a prazo: paid_at dentro do período
          (due_date IS NOT NULL AND paid_at>=? AND paid_at<=?)
          OR
          -- Despesas fixas: sem due_date, paid_at dentro do período
          (due_date IS NULL AND paid_at>=? AND paid_at<=?)
        )
    `).bind(start, end, start, end).first() as Promise<any>,

    env.DB.prepare(`
      SELECT COUNT(*) AS total FROM orders
      WHERE date>=? AND date<=? AND status!='CANCELED'
    `).bind(start, end).first() as Promise<any>,
  ]);

  const rev = ((revenue as any)?.total ?? 0) / 100;
  const exp = ((expensesData as any)?.total ?? 0) / 100;

  return jsonResponse({
    revenue: rev,
    expenses: exp,
    profit: rev - exp,
    orders: (orders as any)?.total ?? 0,
    total_in: rev,
    total_out: exp,
    balance: rev - exp,
    total_orders: (orders as any)?.total ?? 0,
  }, 200, cors);
}

export async function getReportDaily(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const url = new URL(req.url);
  const start = url.searchParams.get('start') ?? new Date().toISOString().slice(0, 10);
  const end = url.searchParams.get('end') ?? start;

  const rows = await env.DB.prepare(`
    SELECT
      date,
      COALESCE(SUM(CASE WHEN type='IN'  THEN amount_cents ELSE 0 END), 0) AS "in",
      COALESCE(SUM(CASE WHEN type='OUT' THEN amount_cents ELSE 0 END), 0) AS "out",
      COALESCE(SUM(CASE WHEN type='IN'  THEN amount_cents ELSE 0 END), 0) -
      COALESCE(SUM(CASE WHEN type='OUT' THEN amount_cents ELSE 0 END), 0) AS balance,
      COUNT(*) AS entries
    FROM cash_entries
    WHERE date >= ? AND date <= ?
    GROUP BY date ORDER BY date ASC
  `).bind(start, end).all();

  return jsonResponse(rows.results, 200, cors);
}

export async function getReportTopProducts(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const url = new URL(req.url);
  const start = url.searchParams.get('start') ?? new Date().toISOString().slice(0, 10);
  const end = url.searchParams.get('end') ?? start;

  const orders = await env.DB.prepare(`
    SELECT items FROM orders WHERE date>=? AND date<=? AND status!='CANCELED'
  `).bind(start, end).all();

  const tally: Record<string, { quantity: number; revenue: number }> = {};
  for (const row of orders.results as any[]) {
    const items: any[] = Array.isArray(row.items) ? row.items : (() => { try { return JSON.parse(row.items); } catch { return []; } })();
    for (const item of items) {
      const key = item.name || item.id || 'Desconhecido';
      if (!tally[key]) tally[key] = { quantity: 0, revenue: 0 };
      tally[key].quantity += item.quantity || 1;
      tally[key].revenue += (item.price || 0) * (item.quantity || 1);
    }
  }

  const result = Object.entries(tally)
    .map(([product, v]) => ({ product, ...v }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 20);

  return jsonResponse(result, 200, cors);
}

// ════════════════════════════════════════════════════════════════
// PRODUCTION PLAN — stored as JSON blob in KV cache keyed by date
// ════════════════════════════════════════════════════════════════
export async function getProductionPlan(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const date = new URL(req.url).searchParams.get('date') ?? new Date().toISOString().slice(0, 10);
  try {
    const raw = await env.CACHE.get(`production:${date}`);
    const items = raw ? JSON.parse(raw) : [];
    return jsonResponse({ date, items }, 200, cors);
  } catch {
    return jsonResponse({ date, items: [] }, 200, cors);
  }
}

export async function saveProductionPlan(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const body: any = await req.json();
  const { date, items } = body;
  if (!date) return errorResponse('date required', 400, cors);
  try {
    // Store in KV for 7 days
    await env.CACHE.put(`production:${date}`, JSON.stringify(items ?? []), { expirationTtl: 7 * 86400 });
    return jsonResponse({ ok: true, date }, 200, cors);
  } catch (err: any) {
    return errorResponse(`Failed to save plan: ${err.message}`, 500, cors);
  }
}
