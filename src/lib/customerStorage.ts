// Manage guest customer data and order history in localStorage

const CUSTOMER_KEY  = 'gabs_customer';
const ORDERS_KEY    = 'gabs_orders';

export interface SavedCustomer {
  name: string;
  phone: string;
  email: string;
  address?: string;
}

export interface LocalOrder {
  id: string;
  createdAt: string;
  items: { name: string; quantity: number; price: number }[];
  total: number;
  status: string;
  deliveryType: string;
  paymentMethod: string;
}

// ── Customer data ─────────────────────────────────────────────────────────────
export function getCustomerData(): SavedCustomer | null {
  try {
    const s = localStorage.getItem(CUSTOMER_KEY);
    return s ? JSON.parse(s) : null;
  } catch { return null; }
}

export function saveCustomerData(data: SavedCustomer) {
  try { localStorage.setItem(CUSTOMER_KEY, JSON.stringify(data)); } catch {}
}

export function clearCustomerData() {
  try { localStorage.removeItem(CUSTOMER_KEY); } catch {}
}

// ── Local order history (guest only) ─────────────────────────────────────────
export function getLocalOrders(): LocalOrder[] {
  try {
    const s = localStorage.getItem(ORDERS_KEY);
    return s ? JSON.parse(s) : [];
  } catch { return []; }
}

export function saveLocalOrder(order: LocalOrder) {
  try {
    const existing = getLocalOrders();
    const updated = [order, ...existing.filter(o => o.id !== order.id)].slice(0, 50);
    localStorage.setItem(ORDERS_KEY, JSON.stringify(updated));
  } catch {}
}

export function clearLocalOrders() {
  try { localStorage.removeItem(ORDERS_KEY); } catch {}
}
