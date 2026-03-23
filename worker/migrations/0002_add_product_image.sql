-- D1 Migration 0002: Add image_url to products

ALTER TABLE products ADD COLUMN image_url TEXT;
