import type { Env } from '../index';
import { jsonResponse, errorResponse } from '../lib/cors';

// GET /api/catalog — reads from KV cache first, falls back to D1
export async function getCatalog(
  _req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const CACHE_KEY = 'catalog:all';
  const CACHE_TTL = 300; // 5 minutes

  try {
    const cached = await env.CACHE.get(CACHE_KEY);
    if (cached) return jsonResponse(JSON.parse(cached), 200, cors);
  } catch {}

  try {
    const { results: cats } = await env.DB.prepare('SELECT * FROM categories').all();
    const { results: prods } = await env.DB.prepare('SELECT * FROM products').all();

    const activeProds = (prods as any[]).filter(p => {
      const isAvail = p.available !== undefined ? p.available : p.active;
      return isAvail === 1 || isAvail === true;
    });

    const result = (cats as any[])
      .map((cat: any) => ({
        id:       cat.id,
        title:    cat.title,
        price:    cat.price_cents ? cat.price_cents / 100 : 0,
        position: cat.sort_order ?? 0,
        available: cat.active ?? 1,
        items:    activeProds
                    .filter((p: any) => p.category_id === cat.id)
                    .map((p: any) => ({
                      id: p.id,
                      category_id: p.category_id,
                      name: p.name,
                      highlight: p.highlight ?? 0,
                      position: p.sort_order ?? 0,
                      available: p.active ?? 1,
                      price: p.price_cents ? p.price_cents / 100 : 0,
                      image_url: p.image_url ?? null
                    }))
                    .sort((a, b) => a.position - b.position),
      }))
      .filter((cat: any) => cat.available !== 0)
      .sort((a, b) => a.position - b.position);

    try { await env.CACHE.put(CACHE_KEY, JSON.stringify(result), { expirationTtl: CACHE_TTL }); } catch {}

    return jsonResponse(result, 200, cors);
  } catch (err: any) {
    console.error('[catalog] getCatalog error:', err?.message || err);
    return errorResponse(`Catalog query failed: ${err?.message}`, 500, cors);
  }
}

// GET /api/catalog/admin — returns ALL products including unavailable (admin only)
export async function getCatalogAdmin(
  _req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  try {
    const { results: cats } = await env.DB.prepare('SELECT * FROM categories ORDER BY sort_order ASC').all();
    const { results: prods } = await env.DB.prepare('SELECT * FROM products ORDER BY sort_order ASC').all();

    const result = (cats as any[]).map((cat: any) => ({
      id:       cat.id,
      title:    cat.title,
      price:    cat.price_cents ? cat.price_cents / 100 : 0,
      position: cat.sort_order ?? 0,
      available: cat.active ?? 1,
      items:    (prods as any[])
                  .filter((p: any) => p.category_id === cat.id)
                  .map((p: any) => ({
                    id: p.id,
                    category_id: p.category_id,
                    name: p.name,
                    highlight: p.highlight ?? 0,
                    position: p.sort_order ?? 0,
                    available: p.active ?? 1,
                    image_url: p.image_url ?? null
                  }))
                  .sort((a, b) => a.position - b.position),
    })).sort((a, b) => a.position - b.position);

    return jsonResponse(result, 200, cors);
  } catch (err: any) {
    console.error('[catalog] getCatalogAdmin error:', err?.message || err);
    return errorResponse(`Catalog admin query failed: ${err?.message}`, 500, cors);
  }
}

// POST /api/catalog/categories
export async function upsertCategory(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const body: any = await req.json();
  if (!body.title) return errorResponse('title required', 400, cors);

  const price_cents = Math.round(parseFloat(String(body.price || 0)) * 100);

  if (body.id) {
    await env.DB.prepare(
      `UPDATE categories SET title=?, price_cents=?, sort_order=COALESCE(?, sort_order), image_url=COALESCE(?, image_url) WHERE id=?`
    ).bind(body.title, price_cents, body.position ?? null, body.image_url ?? null, body.id).run();
    await invalidateCatalogCache(env);
    return jsonResponse({ id: body.id }, 200, cors);
  }

  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  await env.DB.prepare(
    'INSERT INTO categories (id, title, price_cents, sort_order, image_url) VALUES (?, ?, ?, ?, ?)'
  ).bind(id, body.title, price_cents, body.position ?? 0, body.image_url ?? null).run();
  await invalidateCatalogCache(env);
  return jsonResponse({ id }, 201, cors);
}

// POST /api/catalog/products
export async function upsertProduct(
  req: Request, env: Env, cors: Record<string, string>
): Promise<Response> {
  const body: any = await req.json();
  if (!body.category_id && !body.id) return errorResponse('category_id required', 400, cors);

  if (body.id) {
    await env.DB.prepare(
      `UPDATE products
       SET name=?, highlight=?, active=?, sort_order=COALESCE(?, sort_order), category_id=COALESCE(?, category_id), image_url=?
       WHERE id=?`
    ).bind(
      body.name ?? 'Produto',
      body.highlight ?? 0,
      body.available ?? 1,
      body.position ?? null,
      body.category_id ?? null,
      body.image_url !== undefined ? body.image_url : null,
      body.id
    ).run();
    await invalidateCatalogCache(env);
    return jsonResponse({ id: body.id }, 200, cors);
  }

  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  await env.DB.prepare(
    'INSERT INTO products (id, category_id, name, highlight, sort_order, active, image_url) VALUES (?, ?, ?, ?, ?, 1, ?)'
  ).bind(
    id, body.category_id, body.name ?? 'Produto', body.highlight ?? 0, body.position ?? 0, body.image_url ?? null
  ).run();
  await invalidateCatalogCache(env);
  return jsonResponse({ id }, 201, cors);
}

// DELETE /api/catalog/products/:id (soft-delete: active=0)
export async function deleteProduct(
  _req: Request, env: Env, cors: Record<string, string>, id: string
): Promise<Response> {
  await env.DB.prepare('UPDATE products SET active=0 WHERE id=?').bind(id).run();
  await invalidateCatalogCache(env);
  return jsonResponse({ ok: true }, 200, cors);
}

// DELETE /api/catalog/categories/:id
export async function deleteCategory(
  _req: Request, env: Env, cors: Record<string, string>, id: string
): Promise<Response> {
  await env.DB.prepare('DELETE FROM categories WHERE id=?').bind(id).run();
  await invalidateCatalogCache(env);
  return jsonResponse({ ok: true }, 200, cors);
}

// PATCH /api/catalog/products/:id/availability
export async function setProductAvailability(
  req: Request, env: Env, cors: Record<string, string>, id: string
): Promise<Response> {
  const { available }: any = await req.json();
  await env.DB.prepare('UPDATE products SET active=? WHERE id=?')
    .bind(available ? 1 : 0, id).run();
  await invalidateCatalogCache(env);
  return jsonResponse({ ok: true }, 200, cors);
}

async function invalidateCatalogCache(env: Env) {
  try { await env.CACHE.delete('catalog:all'); } catch {}
}
