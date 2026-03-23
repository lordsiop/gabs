-- ─────────────────────────────────────────────────────────────────
-- Gab's Doces · Cloudflare D1 Schema
-- Apply: wrangler d1 execute gabs-db --file=schema.sql --remote
-- ─────────────────────────────────────────────────────────────────

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- ─── Settings ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT OR IGNORE INTO settings (key, value) VALUES
  ('store_name',         'Gab''s Doces'),
  ('whatsapp',           '5500000000000'),
  ('delivery_fee_base',  '5.00'),
  ('delivery_radius_km', '10'),
  ('mp_access_token',    ''),
  ('mp_public_key',      ''),
  ('store_open',         '1'),
  ('free_delivery_above','80.00'),
  ('loyalty_goal',       '10'),
  ('loyalty_gift_desc',  '1 Bolo Caseiro ou R$ 20 em desconto');

-- ─── Categories ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS categories (
  id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  title       TEXT NOT NULL,
  price_cents INTEGER NOT NULL DEFAULT 0,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  active      INTEGER NOT NULL DEFAULT 1,
  image_url   TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ─── Products ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS products (
  id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  highlight   INTEGER NOT NULL DEFAULT 0,
  active      INTEGER NOT NULL DEFAULT 1,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  image_url   TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ─── Customers ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS customers (
  id                TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  name              TEXT NOT NULL,
  phone             TEXT UNIQUE,
  email             TEXT,
  cpf               TEXT,
  address           TEXT,
  notes             TEXT,
  last_order_id     TEXT,
  last_order_at     TEXT,
  total_orders      INTEGER NOT NULL DEFAULT 0,
  total_spent_cents INTEGER NOT NULL DEFAULT 0,
  source            TEXT DEFAULT 'web',
  photo_url         TEXT,
  password_hash     TEXT,
  birthday          TEXT,
  created_at        TEXT NOT NULL DEFAULT (datetime('now', '-3 hours')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now', '-3 hours'))
);
CREATE INDEX IF NOT EXISTS idx_customers_email ON customers(email);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
CREATE INDEX IF NOT EXISTS idx_customers_name  ON customers(name COLLATE NOCASE);

-- ─── Orders ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS orders (
  id                 TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  customer_id        TEXT REFERENCES customers(id),
  status             TEXT NOT NULL DEFAULT 'CREATED',
  amount_cents       INTEGER NOT NULL DEFAULT 0,
  currency           TEXT NOT NULL DEFAULT 'BRL',
  customer_name      TEXT,
  customer_phone     TEXT,
  customer_email     TEXT,
  customer_doc       TEXT,
  address            TEXT,
  delivery_type      TEXT NOT NULL DEFAULT 'delivery',
  delivery_fee_cents INTEGER DEFAULT 0,
  payment_method     TEXT,
  payment_status     TEXT NOT NULL DEFAULT 'pending',
  lat                REAL,
  lng                REAL,
  notes              TEXT,
  items              TEXT NOT NULL DEFAULT '[]',
  subtotal_cents     INTEGER NOT NULL DEFAULT 0,
  delivery_cents     INTEGER NOT NULL DEFAULT 0,
  date               TEXT NOT NULL DEFAULT (date('now')),
  created_at         TEXT NOT NULL DEFAULT (datetime('now', '-3 hours')),
  updated_at         TEXT NOT NULL DEFAULT (datetime('now', '-3 hours'))
);
CREATE INDEX IF NOT EXISTS idx_orders_date   ON orders(date);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_phone  ON orders(customer_phone);

-- ─── Payments ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS payments (
  id             TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  order_id       TEXT NOT NULL REFERENCES orders(id),
  mp_payment_id  TEXT,
  method         TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending',
  status_detail  TEXT,
  amount_cents   INTEGER NOT NULL DEFAULT 0,
  qr_code        TEXT,
  qr_code_base64 TEXT,
  ticket_url     TEXT,
  expires_at     TEXT,
  raw            TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now', '-3 hours')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now', '-3 hours'))
);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_mp_id ON payments(mp_payment_id);

-- ─── Stock ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS stock (
  id           TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  name         TEXT NOT NULL,
  category     TEXT,
  unit         TEXT NOT NULL DEFAULT 'un',
  quantity     REAL NOT NULL DEFAULT 0,
  min_quantity REAL NOT NULL DEFAULT 0,
  cost_price   INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (datetime('now', '-3 hours')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now', '-3 hours'))
);

-- ─── Cash Entries ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS cash_entries (
  id             TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  type           TEXT NOT NULL, -- IN / OUT
  description    TEXT NOT NULL,
  amount_cents   INTEGER NOT NULL DEFAULT 0,
  category       TEXT,
  date           TEXT NOT NULL DEFAULT (date('now')),
  payment_method TEXT,
  order_id       TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now', '-3 hours'))
);
CREATE INDEX IF NOT EXISTS idx_cash_date ON cash_entries(date);

-- ─── Expenses ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS expenses (
  id           TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  description  TEXT NOT NULL,
  amount_cents INTEGER NOT NULL DEFAULT 0,
  type         TEXT NOT NULL DEFAULT 'FIXED',
  due_day      INTEGER,
  due_date     TEXT,
  is_paid      INTEGER NOT NULL DEFAULT 0,
  paid_at      TEXT,
  notes        TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now', '-3 hours')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now', '-3 hours'))
);

-- ─── Order Events (status history) ───────────────────────────────
CREATE TABLE IF NOT EXISTS order_events (
  id         TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  order_id   TEXT NOT NULL REFERENCES orders(id),
  status     TEXT NOT NULL,
  note       TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', '-3 hours'))
);
CREATE INDEX IF NOT EXISTS idx_events_order ON order_events(order_id);
