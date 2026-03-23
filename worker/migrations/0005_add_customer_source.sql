-- Migration 0005: Add source column to customers
ALTER TABLE customers ADD COLUMN source TEXT DEFAULT 'web';
