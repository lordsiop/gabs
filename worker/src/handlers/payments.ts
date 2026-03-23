import type { Env } from '../index';
import { jsonResponse, errorResponse } from '../lib/cors';

function newId() {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 16);
}

// ── CRC-16 ───────────────────────────────────────────────────────────────────
function crc16(str: string): string {
  let crc = 0xFFFF;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
    }
  }
  return (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
}

function buildPixPayload(key: string, name: string, city: string, amount: number, txId: string): string {
  const sanitize = (s: string, max: number) =>
    s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9 ]/g, '').slice(0, max).trim();

  const safeName = sanitize(name, 25);
  const safeCity = sanitize(city, 15);
  const safeId   = sanitize(txId, 25).replace(/\s/g, '') || 'PAGAMENTO';
  const f = (id: string, v: string) => id + v.length.toString().padStart(2, '0') + v;

  const merchantInfo   = f('00', 'br.gov.bcb.pix') + f('01', key);
  const additionalData = f('05', safeId);
  const payload =
    f('00', '01') + f('26', merchantInfo) + f('52', '0000') +
    f('53', '986') + f('54', amount.toFixed(2)) + f('58', 'BR') +
    f('59', safeName) + f('60', safeCity) + f('62', additionalData) + '6304';
  return payload + crc16(payload);
}

// ── POST /api/payments/pix ────────────────────────────────────────────────────
export async function createPixPayment(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  let body: any;
  try { body = await req.json(); }
  catch { return errorResponse('Invalid JSON body', 400, cors); }

  const { order_id, payer, amount: clientAmount } = body;
  if (!order_id) return errorResponse('order_id required', 400, cors);

  const order = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(order_id).first() as any;
  if (!order) return errorResponse('Order not found', 404, cors);

  const amount = Number(clientAmount ?? (order.amount_cents / 100));

  // ── MercadoPago path ───────────────────────────────────────────────────────
  if ((env as any).MP_ACCESS_TOKEN) {
    try {
      const mpRes = await fetch('https://api.mercadopago.com/v1/payments', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${(env as any).MP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
          'X-Idempotency-Key': `${order_id}-pix-${Date.now()}`,
        },
        body: JSON.stringify({
          transaction_amount: amount,
          description: `Pedido #${order_id.slice(-6).toUpperCase()}`,
          payment_method_id: 'pix',
          payer: { email: payer?.email || order.customer_email || 'cliente@gabsdoces.com.br' },
          external_reference: order_id,
        }),
      });

      const data: any = await mpRes.json();

      if (mpRes.ok) {
        // BUG-04 fix: update payment_status to 'pix_pending' so we track it
        await env.DB.prepare(
          `UPDATE orders SET payment_status='pix_pending', updated_at=datetime('now', '-3 hours') WHERE id=?`
        ).bind(order_id).run();

        // Record the mp_payment_id in payments table
        await env.DB.prepare(`
          INSERT OR IGNORE INTO payments (id, order_id, mp_payment_id, method, status, amount_cents, qr_code, expires_at)
          VALUES (?, ?, ?, 'pix', 'pending', ?, ?, datetime('now', '+30 minutes', '-3 hours'))
        `).bind(
          newId(), order_id, String(data.id), order.amount_cents,
          data.point_of_interaction?.transaction_data?.qr_code ?? null
        ).run();

        return jsonResponse({
          payment_id:     String(data.id),
          mp_payment_id:  String(data.id),
          status:         data.status,
          qr_code:        data.point_of_interaction?.transaction_data?.qr_code,
          qr_code_base64: data.point_of_interaction?.transaction_data?.qr_code_base64,
          expires_at:     new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        }, 201, cors);
      } else {
        console.error('[MercadoPago Error]', JSON.stringify(data));
        // Fall through to EMV PIX
      }
    } catch (err: any) {
      console.error('[MercadoPago] fetch failed, falling back to EMV PIX:', err.message);
    }
  }

  // ── EMV PIX direto ─────────────────────────────────────────────────────────
  const settingsRows = await env.DB.prepare(
    "SELECT key, value FROM settings WHERE key IN ('pix_key','pix_name','pix_city')"
  ).all();
  const s: Record<string, string> = {};
  for (const r of settingsRows.results as any[]) s[(r as any).key] = (r as any).value;

  if (!s.pix_key) {
    return errorResponse(
      'Chave PIX não configurada. Acesse Admin → Config e preencha os dados do PIX.',
      422, cors
    );
  }

  const txId    = order_id.slice(-25);
  const pixCode = buildPixPayload(s.pix_key, s.pix_name || 'GABS DOCES', s.pix_city || 'BRASIL', amount, txId);

  // BUG-04 fix: update payment_status
  await env.DB.prepare(
    `UPDATE orders SET payment_status='pix_pending', updated_at=datetime('now', '-3 hours') WHERE id=?`
  ).bind(order_id).run();

  return jsonResponse({
    payment_id:     newId(),
    status:         'pending',
    qr_code:        pixCode,
    expires_at:     new Date(Date.now() + 30 * 60 * 1000).toISOString(),
  }, 201, cors);
}

// ── POST /webhooks/mercadopago ─────────────────────────────────────────────
// BUG-03: Full implementation of MP webhook
export async function handleMercadoPagoWebhook(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  try {
    // MP sends notification as query params and/or JSON body
    const url    = new URL(req.url);
    const dataId = url.searchParams.get('data.id');
    const type   = url.searchParams.get('type');

    // MP also sends JSON body
    let body: any = {};
    try { body = await req.json(); } catch {}

    const paymentId = dataId || body?.data?.id;
    const eventType = type   || body?.type;

    if (eventType !== 'payment' || !paymentId) {
      return new Response('OK', { status: 200 });
    }

    console.log(`[MP Webhook] Payment notification id=${paymentId}`);

    // Fetch payment details from MP
    const mpToken = (env as any).MP_ACCESS_TOKEN;
    if (!mpToken) return new Response('OK', { status: 200 });

    const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
      headers: { 'Authorization': `Bearer ${mpToken}` },
    });

    if (!mpRes.ok) {
      console.error(`[MP Webhook] Failed to fetch payment ${paymentId}: ${mpRes.status}`);
      return new Response('OK', { status: 200 });
    }

    const payment: any = await mpRes.json();
    const orderId = payment.external_reference;
    if (!orderId) return new Response('OK', { status: 200 });

    const mpStatus = payment.status; // approved, pending, rejected, cancelled

    if (mpStatus === 'approved') {
      // Mark order payment as paid, advance to CONFIRMED
      await env.DB.prepare(`
        UPDATE orders
        SET payment_status='paid', status='CONFIRMED', updated_at=datetime('now')
        WHERE id=? AND status='CREATED'
      `).bind(orderId).run();

      // Update payments record
      await env.DB.prepare(`
        UPDATE payments SET status='approved', updated_at=datetime('now')
        WHERE mp_payment_id=?
      `).bind(String(paymentId)).run();

      // Log event
      try {
        await env.DB.prepare(
          'INSERT OR IGNORE INTO order_events (id, order_id, status, note) VALUES (?,?,?,?)'
        ).bind(newId(), orderId, 'CONFIRMED', `PIX aprovado MP#${paymentId}`).run();
      } catch {}

      console.log(`[MP Webhook] Order ${orderId} payment approved → status CONFIRMED`);

    } else if (mpStatus === 'rejected' || mpStatus === 'cancelled') {
      await env.DB.prepare(`
        UPDATE orders
        SET payment_status='failed', updated_at=datetime('now')
        WHERE id=?
      `).bind(orderId).run();

      await env.DB.prepare(`
        UPDATE payments SET status=?, updated_at=datetime('now') WHERE mp_payment_id=?
      `).bind(mpStatus, String(paymentId)).run();

      console.log(`[MP Webhook] Order ${orderId} payment ${mpStatus}`);
    }

  } catch (e: any) {
    console.error('[Webhook Error]', e.message);
  }

  return new Response('OK', { status: 200 });
}
