import { D1Database, KVNamespace, R2Bucket } from '@cloudflare/workers-types';

import { corsHeaders, handleCors, jsonResponse, errorResponse } from './lib/cors';
import { requireAdmin, checkRateLimit } from './lib/auth';
import { createOrder, listOrders, getOrder, updateOrderStatus, batchUpdateStatus } from './handlers/orders';
import { getCatalog, getCatalogAdmin, upsertCategory, upsertProduct, deleteProduct, deleteCategory, setProductAvailability } from './handlers/catalog';
import { getSettings, saveSettings } from './handlers/settings';
import { calculateDelivery } from './handlers/delivery';
import {
  listCustomers, upsertCustomer,
  listStock, upsertStock, deductStock, getStockAvailability, checkStockItem,
  listCash, addCashEntry, deleteCashEntry,
  listExpenses, upsertExpense,
  getReportSummary, getReportDaily, getReportTopProducts,
  getProductionPlan, saveProductionPlan,
} from './handlers/admin';
import { createPixPayment, handleMercadoPagoWebhook } from './handlers/payments';
import { register, login, me } from './handlers/auth';
import { uploadImage, getImage } from './handlers/images';

export interface Env {
  DB: D1Database;
  CACHE: KVNamespace;
  gabs_images: R2Bucket;
  FRONT_BASE_URL: string;
  API_BASE_URL: string;
  MP_ACCESS_TOKEN?: string;
  ADMIN_SECRET?: string;
  ENVIRONMENT?: string;
}

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method;

    // ── CORS headers calculados logo no início — ANTES de qualquer checagem.
    // Isso garante que TODA resposta (erro de auth, rate-limit, 500, 404)
    // carregue os headers corretos. Sem isso, o browser bloqueia mesmo um 500.
    const cors = corsHeaders(env, pathname, request);

    // ── Preflight OPTIONS — responde imediatamente com 204
    const corsResp = handleCors(request, env);
    if (corsResp) return corsResp;

    try {
      // ── Auth — passa cors para que a resposta de 401 também tenha os headers
      const authError = requireAdmin(request, env, pathname);
      if (authError) return withCors(authError, cors);

      // ── Rate limiting — idem
      const rateLimitError = await checkRateLimit(request, env, pathname);
      if (rateLimitError) return withCors(rateLimitError, cors);

      // ── Health
      if (pathname === '/api/health') {
        return jsonResponse({ ok: true, ts: new Date().toISOString(), env: env.ENVIRONMENT || 'production' }, 200, cors);
      }

      // ── Orders
      if (pathname === '/api/orders' && method === 'GET') return listOrders(request, env, cors);
      if (pathname === '/api/orders' && method === 'POST') return createOrder(request, env, cors);

      if (pathname === '/api/orders/batch-status' && method === 'PATCH') {
        return batchUpdateStatus(request, env, cors);
      }

      const orderMatch = pathname.match(/^\/api\/orders\/([^/]+)$/);
      if (orderMatch && method === 'GET') return getOrder(request, env, cors, orderMatch[1]);

      const orderStatusMatch = pathname.match(/^\/api\/orders\/([^/]+)\/status$/);
      if (orderStatusMatch && method === 'PATCH') return updateOrderStatus(request, env, cors, orderStatusMatch[1]);

      // ── Catalog
      if (pathname === '/api/catalog/admin' && method === 'GET') return getCatalogAdmin(request, env, cors);
      if (pathname === '/api/catalog' && method === 'GET') return getCatalog(request, env, cors);
      if (pathname === '/api/catalog/categories' && method === 'POST') return upsertCategory(request, env, cors);
      if (pathname === '/api/catalog/products' && method === 'POST') return upsertProduct(request, env, cors);

      const productIdMatch = pathname.match(/^\/api\/catalog\/products\/([^/]+)$/);
      const productAvailMatch = pathname.match(/^\/api\/catalog\/products\/([^/]+)\/availability$/);
      const categoryIdMatch = pathname.match(/^\/api\/catalog\/categories\/([^/]+)$/);

      if (productIdMatch && method === 'DELETE') return deleteProduct(request, env, cors, productIdMatch[1]);
      if (categoryIdMatch && method === 'DELETE') return deleteCategory(request, env, cors, categoryIdMatch[1]);
      if (productAvailMatch && method === 'PATCH') return setProductAvailability(request, env, cors, productAvailMatch[1]);

      // ── Settings
      if (pathname === '/api/settings' && method === 'GET') return getSettings(request, env, cors);
      if (pathname === '/api/settings' && method === 'POST') return saveSettings(request, env, cors);

      // ── Delivery
      if (pathname === '/api/delivery/calculate' && method === 'POST') return calculateDelivery(request, env, cors);

      // ── Customers
      if (pathname === '/api/customers' && method === 'GET') return listCustomers(request, env, cors);
      if (pathname === '/api/customers' && method === 'POST') return upsertCustomer(request, env, cors);

      // ── Stock
      if (pathname === '/api/stock/availability' && method === 'GET') return getStockAvailability(request, env, cors);
      if (pathname === '/api/stock/check' && method === 'POST') return checkStockItem(request, env, cors);
      if (pathname === '/api/stock' && method === 'GET') return listStock(request, env, cors);
      if (pathname === '/api/stock' && method === 'POST') return upsertStock(request, env, cors);

      const stockDeductMatch = pathname.match(/^\/api\/stock\/([^/]+)\/deduct$/);
      if (stockDeductMatch && method === 'PATCH') return deductStock(request, env, cors, stockDeductMatch[1]);

      // ── Cash
      const cashIdMatch = pathname.match(/^\/api\/cash\/([^/]+)$/);
      if (pathname === '/api/cash' && method === 'GET') return listCash(request, env, cors);
      if (pathname === '/api/cash' && method === 'POST') return addCashEntry(request, env, cors);
      if (cashIdMatch && method === 'DELETE') return deleteCashEntry(request, env, cors, cashIdMatch[1]);

      // ── Expenses
      if (pathname === '/api/expenses' && method === 'GET') return listExpenses(request, env, cors);
      if (pathname === '/api/expenses' && method === 'POST') return upsertExpense(request, env, cors);

      // ── Reports
      if (pathname === '/api/reports/summary' && method === 'GET') return getReportSummary(request, env, cors);
      if (pathname === '/api/reports/daily' && method === 'GET') return getReportDaily(request, env, cors);
      if (pathname === '/api/reports/top-products' && method === 'GET') return getReportTopProducts(request, env, cors);

      // ── Production plan
      if (pathname === '/api/production' && method === 'GET') return getProductionPlan(request, env, cors);
      if (pathname === '/api/production' && method === 'POST') return saveProductionPlan(request, env, cors);

      // ── Images
      const imgMatch = pathname.match(/^\/api\/images\/([^/]+)$/);
      if (pathname === '/api/images/upload' && method === 'POST') return uploadImage(request, env, cors);
      if (imgMatch && method === 'GET') return getImage(request, env, cors, imgMatch[1]);

      // ── Payments (público)
      if (pathname === '/api/payments/pix' && method === 'POST') return createPixPayment(request, env, cors);

      // ── Auth (público)
      if (pathname === '/api/auth/register' && method === 'POST') return register(request, env, cors);
      if (pathname === '/api/auth/login' && method === 'POST') return login(request, env, cors);
      if (pathname === '/api/auth/me' && method === 'GET') return me(request, env, cors);

      // ── Webhooks (público — MercadoPago chama isso)
      if (pathname === '/webhooks/mercadopago' && method === 'POST') return handleMercadoPagoWebhook(request, env, cors);

      return errorResponse('Not found', 404, cors);

    } catch (err: any) {
      // O catch SEMPRE usa o objeto cors calculado no topo —
      // mesmo que o handler interno exploda, o browser recebe os headers.
      console.error(`[worker] unhandled error ${method} ${pathname}:`, err?.stack || err);
      return errorResponse(`Internal server error: ${err?.message || 'unknown'}`, 500, cors);
    }
  },
};

/**
 * Injeta headers CORS em uma Response já existente.
 * Usado para respostas vindas de requireAdmin / checkRateLimit
 * que não recebem o objeto cors diretamente.
 */
function withCors(response: Response, cors: Record<string, string>): Response {
  const newHeaders = new Headers(response.headers);
  for (const [key, value] of Object.entries(cors)) {
    newHeaders.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
}