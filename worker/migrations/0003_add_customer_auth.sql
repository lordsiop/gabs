-- Migration 0003: Add customer auth fields
ALTER TABLE customers ADD COLUMN password_hash TEXT;
ALTER TABLE customers ADD COLUMN birthday TEXT;
