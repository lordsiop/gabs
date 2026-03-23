-- 0004_loyalty_and_profile.sql
-- Adiciona a coluna photo_url para o avatar do Google e configurações do programa de fidelidade

ALTER TABLE customers ADD COLUMN photo_url TEXT;

INSERT OR IGNORE INTO settings (key, value) VALUES
  ('loyalty_goal', '10'),
  ('loyalty_gift_desc', '1 Bolo Caseiro ou R$ 20 em desconto');
