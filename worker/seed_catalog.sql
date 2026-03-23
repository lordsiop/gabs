-- Limpar os catálogos existentes para este seed
DELETE FROM products;
DELETE FROM categories;

-- Inserir Categorias
INSERT INTO categories (id, title, price_cents, sort_order) VALUES
  ('cat_gourmet', 'Dindin Gourmet', 500, 1),
  ('cat_premium', 'Dindin Premium', 700, 2),
  ('cat_kids',    'Dindin Kids',    350, 3);

-- Inserir Produtos - Dindin Gourmet
INSERT INTO products (id, category_id, name, active, sort_order, image_url) VALUES
  (lower(hex(randomblob(8))), 'cat_gourmet', 'Ninho',            1, 1, '/images/ninho.png'),
  (lower(hex(randomblob(8))), 'cat_gourmet', 'Prestígio',        1, 2, '/images/prestigio.png'),
  (lower(hex(randomblob(8))), 'cat_gourmet', 'Maracujá',         1, 3, '/images/maracuja.png'),
  (lower(hex(randomblob(8))), 'cat_gourmet', 'Morango',          1, 4, '/images/morango.png'),
  (lower(hex(randomblob(8))), 'cat_gourmet', 'Chocolate',        1, 5, '/images/chocolate.png'),
  (lower(hex(randomblob(8))), 'cat_gourmet', 'Leite Condensado', 1, 6, '/images/leite-condensado.png');

-- Inserir Produtos - Dindin Premium
INSERT INTO products (id, category_id, name, active, sort_order, highlight, image_url) VALUES
  (lower(hex(randomblob(8))), 'cat_premium', 'Nutella',    1, 1, 1, '/images/01.jpg'),
  (lower(hex(randomblob(8))), 'cat_premium', 'KitKat',     1, 2, 1, '/images/02.jpg'),
  (lower(hex(randomblob(8))), 'cat_premium', 'Paçoca',     1, 3, 0, '/images/03.jpg'),
  (lower(hex(randomblob(8))), 'cat_premium', 'Ovomaltine', 1, 4, 0, '/images/04.jpg');

-- Inserir Produtos - Dindin Kids
INSERT INTO products (id, category_id, name, active, sort_order, image_url) VALUES
  (lower(hex(randomblob(8))), 'cat_kids', 'Tutti-Frutti', 1, 1, '/images/05.jpg'),
  (lower(hex(randomblob(8))), 'cat_kids', 'Uva',          1, 2, '/images/06.jpg'),
  (lower(hex(randomblob(8))), 'cat_kids', 'Limão',        1, 3, '/images/07.jpg'),
  (lower(hex(randomblob(8))), 'cat_kids', 'Laranja',      1, 4, '/images/08.jpg');
