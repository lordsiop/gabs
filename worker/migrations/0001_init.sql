-- Gabs Platform — D1 Migration 0001: Initial Schema
-- Run: wrangler d1 migrations apply gabs-db --local  (dev)
--      wrangler d1 migrations apply gabs-db --remote (prod)

-- =========================================================
-- CORE PAYMENT TABLES (Mercado Pago integration)
-- =========================================================

CREATE TABLE IF NOT EXISTS orders (
  id            TEXT PRIMARY KEY,
  status        TEXT NOT NULL DEFAULT 'CREATED',
  -- CREATED | PENDING | PAID | CANCELED | REFUNDED
  amount_cents  INTEGER NOT NULL,
  currency      TEXT NOT NULL DEFAULT 'BRL',
  customer_name TEXT,
  customer_doc  TEXT,
  customer_email TEXT,
  customer_phone TEXT,
  address       TEXT,
  delivery_type TEXT DEFAULT 'pickup',
  delivery_fee_cents INTEGER DEFAULT 0,
  payment_method TEXT,
  lat           REAL,
  lng           REAL,
  notes         TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id              TEXT PRIMARY KEY,
  order_id        TEXT NOT NULL REFERENCES orders(id),
  mp_payment_id   TEXT UNIQUE,
  method          TEXT NOT NULL,
  -- PIX | CARD
  status          TEXT NOT NULL,
  status_detail   TEXT,
  amount_cents    INTEGER NOT NULL,
  raw             TEXT,
  -- JSON snippet from MP response
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_mp ON payments(mp_payment_id);

CREATE TABLE IF NOT EXISTS webhook_inbox (
  key         TEXT PRIMARY KEY,
  -- HMAC hash of body+request-id+sig
  received_at TEXT NOT NULL,
  mp_topic    TEXT,
  mp_id       TEXT,
  raw_body    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  key        TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
);

-- =========================================================
-- BUSINESS MANAGEMENT TABLES
-- =========================================================

CREATE TABLE IF NOT EXISTS customers (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  phone           TEXT,
  email           TEXT,
  cpf             TEXT,
  address         TEXT,
  notes           TEXT,
  last_order_id   TEXT,
  last_order_at   TEXT,
  total_orders    INTEGER DEFAULT 0,
  total_spent_cents INTEGER DEFAULT 0,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);

CREATE TABLE IF NOT EXISTS stock_items (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  unit         TEXT DEFAULT 'un',
  quantity     REAL DEFAULT 0,
  min_quantity REAL DEFAULT 0,
  cost_price   INTEGER DEFAULT 0,
  -- in cents
  category     TEXT,
  notes        TEXT,
  updated_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cash_entries (
  id             TEXT PRIMARY KEY,
  type           TEXT NOT NULL,
  -- IN | OUT
  description    TEXT NOT NULL,
  amount_cents   INTEGER NOT NULL,
  category       TEXT,
  date           TEXT NOT NULL,
  -- ISO date YYYY-MM-DD
  payment_method TEXT,
  order_id       TEXT,
  created_at     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cash_date ON cash_entries(date);

CREATE TABLE IF NOT EXISTS expenses (
  id          TEXT PRIMARY KEY,
  description TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  type        TEXT NOT NULL DEFAULT 'FIXED',
  -- FIXED | INSTALLMENT
  due_day     INTEGER,
  -- day of month for FIXED (1-31)
  due_date    TEXT,
  -- ISO date for INSTALLMENT
  is_paid     INTEGER DEFAULT 0,
  paid_at     TEXT,
  notes       TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_expenses_due ON expenses(due_date);

-- =========================================================
-- SETTINGS
-- =========================================================

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Default settings
INSERT OR IGNORE INTO settings (key, value) VALUES
  ('payment_methods', '["PIX","Cartão de Crédito","Dinheiro"]'),
  ('base_delivery_fee', '500'),
  ('delivery_fee_per_km', '250'),
  ('store_lat', '-23.55'),
  ('store_lng', '-46.63'),
  ('store_name', 'Gab''s Doces'),
  ('whatsapp', '5511999999999');

-- =========================================================
-- CATALOG
-- =========================================================

CREATE TABLE IF NOT EXISTS categories (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  price_cents INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER DEFAULT 0,
  active     INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS products (
  id          TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES categories(id),
  name        TEXT NOT NULL,
  highlight   INTEGER DEFAULT 0,
  sort_order  INTEGER DEFAULT 0,
  active      INTEGER DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_products_cat ON products(category_id);

-- Default catalog
INSERT OR IGNORE INTO categories(id,title,price_cents,sort_order) VALUES
  ('classicos','Clássicos & Prediletos',700,1),
  ('premium','Linha Premium',800,2),
  ('sublime','Linha Sublime',850,3);

INSERT OR IGNORE INTO products(id,category_id,name,highlight,sort_order) VALUES
  ('c1','classicos','Ninho',0,1),
  ('c2','classicos','Oreo',0,2),
  ('c3','classicos','Paçoca',0,3),
  ('c4','classicos','Coco',0,4),
  ('c5','classicos','Mousse de Maracujá',0,5),
  ('c6','classicos','Mousse de Morango',0,6),
  ('c7','classicos','Chocolate',0,7),
  ('p1','premium','Ninho c/ Nutella',0,1),
  ('p2','premium','Ninho c/ Morango',0,2),
  ('p3','premium','Ninho c/ Oreo',0,3),
  ('p4','premium','Ninho c/ M&Ms',0,4),
  ('p5','premium','Ninho c/ Geleia de Maracujá',0,5),
  ('p6','premium','Capuccino c/ Doce de Leite',1,6),
  ('p7','premium','Doce de Leite c/ Crocante',1,7),
  ('p8','premium','Ovomaltine',0,8),
  ('s1','sublime','Ninho c/ Nutella e Morango',0,1),
  ('s2','sublime','Red Velvet c/ Creme especial',0,2),
  ('s3','sublime','Pistache Gourmet',0,3),
  ('s4','sublime','Ferrero Rocher',0,4),
  ('s5','sublime','Rafaello',0,5);
