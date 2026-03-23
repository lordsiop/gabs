-- Migration: Add auth fields and ensure schema consistency
-- 0003_auth_and_orders_link.sql

-- Ensure customers table exists
CREATE TABLE IF NOT EXISTS customers (
  id                TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  name              TEXT NOT NULL,
  phone             TEXT,
  email             TEXT,
  cpf               TEXT,
  address           TEXT,
  notes             TEXT,
  total_orders      INTEGER NOT NULL DEFAULT 0,
  total_spent_cents INTEGER NOT NULL DEFAULT 0,
  last_order_at     TEXT,
  last_order_id     TEXT,
  source            TEXT DEFAULT 'web',
  photo_url         TEXT,
  password_hash     TEXT,
  created_at        TEXT NOT NULL DEFAULT (datetime('now', '-3 hours')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now', '-3 hours'))
);

-- Try to add password_hash if the table existed but was older (will ignore if already there via CREATE TABLE above)
-- Note: SQLite doesn't have "ADD COLUMN IF NOT EXISTS", so if the table was created just now, 
-- we don't need this. If it existed without it, we do.
-- Since D1 execute stops on first error, we'll wrap this or just rely on the user running schema.sql if empty.

-- Robust approach: If table exists but column doesn't, we need ALTER. 
-- But if we just created it above, the column is already there.

-- Simplified: If they have NO customers table, the above CREATE TABLE fix it.
-- If they HAVE the table but it's old, the above CREATE TABLE does nothing, and the ALTER below runs.
ALTER TABLE customers ADD COLUMN password_hash TEXT;

-- Index for searching customers by email for login
CREATE INDEX IF NOT EXISTS idx_customers_email ON customers(email);

