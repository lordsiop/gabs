// FILE: src/services/api.ts
const BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8787';

// SEC-01: Token stored in localStorage, sent on every request
function getToken(): string {
  try { 
    // Admin secret takes precedence for admin actions if set
    const admin = localStorage.getItem('gabs_admin_token');
    if (admin) return admin;
    // Otherwise use user session token
    const auth = localStorage.getItem('gabs_auth');
    if (auth) {
      const parsed = JSON.parse(auth);
      return parsed.token || '';
    }
    return '';
  } catch { return ''; }
}

export function setAdminToken(token: string) {
  try { localStorage.setItem('gabs_admin_token', token); } catch {}
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const token = getToken();
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      ...(options?.headers || {}),
    },
    ...options,
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => `HTTP ${res.status}`);
    try {
      const parsed = JSON.parse(errText);
      const e = new Error(parsed.message || parsed.error || `API Error ${res.status}: ${errText}`) as any;
      e.status = res.status;
      e.code = parsed.code || parsed.error;
      e.items = parsed.items;
      throw e;
    } catch (parseErr) {
      if (parseErr instanceof Error && parseErr.name !== 'SyntaxError') throw parseErr;
      const e = new Error(`API Error ${res.status}: ${errText}`) as any;
      e.status = res.status;
      throw e;
    }
  }
  return res.json() as Promise<T>;
}

export const api = {
  getCatalog: () => request<any[]>('/api/catalog'),

  // Admin-only catalog — returns ALL products including unavailable ones
  getCatalogAdmin: () => request<any[]>('/api/catalog/admin'),

  saveCategory: (category: any) =>
    request('/api/catalog/categories', { method: 'POST', body: JSON.stringify(category) }),

  deleteCategory: (id: string) =>
    request(`/api/catalog/categories/${id}`, { method: 'DELETE' }),

  saveProduct: (product: any) =>
    request('/api/catalog/products', { method: 'POST', body: JSON.stringify(product) }),

  deleteProduct: (id: string) =>
    request(`/api/catalog/products/${id}`, { method: 'DELETE' }),

  setProductAvailability: (id: string, available: boolean) =>
    request(`/api/catalog/products/${id}/availability`, {
      method: 'PATCH',
      body: JSON.stringify({ available }),
    }),

  getSettings: () => request<any>('/api/settings'),

  saveSettings: (settings: any) =>
    request('/api/settings', { method: 'POST', body: JSON.stringify(settings) }),

  calculateDelivery: (lat: number, lng: number) =>
    request<{ distance: number; fee: number; fee_cents: number; free_delivery_above: number }>('/api/delivery/calculate', {
      method: 'POST',
      body: JSON.stringify({ lat, lng }),
    }),

  createOrder: (data: any) =>
    request<{ id: string; status: string; amount_cents: number }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getOrders: (params?: { date?: string; status?: string; phone?: string; customer_id?: string }) => {
    const filtered = params ? Object.fromEntries(Object.entries(params).filter(([, v]) => v)) : {};
    const qs = Object.keys(filtered).length ? '?' + new URLSearchParams(filtered as any).toString() : '';
    return request<any[]>(`/api/orders${qs}`);
  },

  getOrder: (id: string) => request<any>(`/api/orders/${id}`),

  updateOrderStatus: (id: string, status: string) =>
    request(`/api/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  batchUpdateStatus: (ids: string[], status: string) =>
    request('/api/orders/batch-status', {
      method: 'PATCH',
      body: JSON.stringify({ ids, status }),
    }),

  getMpPublicKey: () => request<{ public_key: string }>('/api/mp/public-key'),

  createPixPayment: (data: { order_id: string; payer?: any; amount?: number }) =>
    request<{
      payment_id: string;
      mp_payment_id?: string;
      status: string;
      qr_code?: string;
      qr_code_base64?: string;
      expires_at?: string;
    }>('/api/payments/pix', { method: 'POST', body: JSON.stringify(data) }),

  register: (data: { name: string; email: string; password: string; birthday?: string; phone?: string }) =>
    request<{ id: string; token: string; user: any }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  login: (data: { email: string; password: string }) =>
    request<{ token: string; user: any }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    }),


  getMe: () => request<{ user: any; loyalty: any }>('/api/auth/me'),

  getCustomers: (q?: string) => {
    const qs = q ? `?q=${encodeURIComponent(q)}` : '';
    return request<any[]>(`/api/customers${qs}`);
  },

  saveCustomer: (data: any) =>
    request('/api/customers', { method: 'POST', body: JSON.stringify(data) }),

  getStock: () => request<any[]>('/api/stock'),

  saveStockItem: (data: any) =>
    request('/api/stock', { method: 'POST', body: JSON.stringify(data) }),

  getStockAvailability: () => request<{ product_id: string; available_qty: number }[]>('/api/stock/availability'),

  checkStockItem: (productId: string, qty: number) =>
    request<{ available_qty: number; ok: boolean }>('/api/stock/check', {
      method: 'POST',
      body: JSON.stringify({ product_id: productId, qty }),
    }),

  deductStock: (id: string, quantity: number) =>
    request(`/api/stock/${id}/deduct`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    }),

  saveProductionPlan: (date: string, items: { name: string; quantity: number; unit: string }[]) =>
    request('/api/production', {
      method: 'POST',
      body: JSON.stringify({ date, items }),
    }),

  getProductionPlan: (date: string) =>
    request<{ date: string; items: any[] }>(`/api/production?date=${date}`),

  getCashEntries: (params?: { date?: string; start?: string; end?: string }) => {
    const qs = params ? '?' + new URLSearchParams(params as any).toString() : '';
    return request<any[]>(`/api/cash${qs}`).then(rows => 
      rows.map(r => ({ ...r, amount: r.amount_cents ? r.amount_cents / 100 : 0 }))
    );
  },

  addCashEntry: (data: any) =>
    request('/api/cash', { method: 'POST', body: JSON.stringify(data) }),

  deleteCashEntry: (id: string) =>
    request(`/api/cash/${id}`, { method: 'DELETE' }),

  getExpenses: (paid?: boolean) => {
    const qs = paid !== undefined ? `?paid=${paid}` : '';
    return request<any[]>(`/api/expenses${qs}`).then(rows => 
      rows.map(r => ({ ...r, amount: r.amount_cents ? r.amount_cents / 100 : 0 }))
    );
  },

  saveExpense: (data: any) =>
    request('/api/expenses', { method: 'POST', body: JSON.stringify(data) }),

  getReportSummary: (start: string, end: string) =>
    request<any>(`/api/reports/summary?start=${start}&end=${end}`).then(s => ({
      ...s,
      revenue: (s.revenue?.total ?? 0) / 100,
      expenses: (s.expenses?.total ?? 0) / 100,
      profit: (s.profit ?? 0) / 100,
      total_in: (s.total_in ?? 0) / 100,
      total_out: (s.total_out ?? 0) / 100,
      balance: (s.balance ?? 0) / 100,
      pending_expenses: (s.pending_expenses ?? 0) / 100,
    })),

  getReportDaily: (start: string, end: string) =>
    request<any[]>(`/api/reports/daily?start=${start}&end=${end}`).then(rows =>
      rows.map(r => ({
        ...r,
        in: (r.in ?? 0) / 100,
        out: (r.out ?? 0) / 100,
        balance: (r.balance ?? 0) / 100,
      }))
    ),

  getReportTopProducts: (start: string, end: string) =>
    request<{ product: string; quantity: number; revenue: number }[]>(
      `/api/reports/top-products?start=${start}&end=${end}`
    ),

  uploadImage: async (file: File) => {
    // Helper function to compress image via Canvas
    const compressImage = (file: File): Promise<File> => new Promise((resolve) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 800;
          const MAX_HEIGHT = 800;
          let { width, height } = img;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          
          canvas.toBlob((blob) => {
            if (blob) {
              const newFile = new File([blob], file.name.replace(/\.[^/.]+$/, ".webp"), {
                type: 'image/webp',
                lastModified: Date.now(),
              });
              resolve(newFile);
            } else {
              resolve(file); // fallback se falhar
            }
          }, 'image/webp', 0.8);
        };
        img.onerror = () => resolve(file); // fallback
      };
      reader.onerror = () => resolve(file); // fallback
    });

    const compressedFile = await compressImage(file);

    const formData = new FormData();
    formData.append('file', compressedFile);
    
    const token = getToken();
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${BASE}/api/images/upload`, {
      method: 'POST',
      headers,
      body: formData,
    });

    if (!res.ok) {
      const err = await res.text().catch(() => `HTTP ${res.status}`);
      throw new Error(`API Error ${res.status}: ${err}`);
    }
    return res.json() as Promise<{ id: string; url: string }>;
  },

  getImageUrl: (path?: string) => {
    if (!path) return '';
    if (path.startsWith('http')) return path;
    
    // Fallback for older entries saved as /api/images/filename
    const filename = path.split('/').pop();
    return `https://pub-c49cddc104bf41a196a0196bbe2842aa.r2.dev/${filename}`;
  },
};
