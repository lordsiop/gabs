-- Migration: adiciona coluna category na tabela expenses
ALTER TABLE expenses ADD COLUMN category TEXT;
