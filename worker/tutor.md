cd gabs-worker
npm install

# 1. Criar banco e namespace
npx wrangler d1 create gabs-db        # copiar database_id → wrangler.toml
npx wrangler kv namespace create CACHE # copiar id → wrangler.toml

# 2. Aplicar schema
npm run db:migrate

# 3. Setar credenciais do MercadoPago
npx wrangler secret put MP_ACCESS_TOKEN
npx wrangler secret put MP_PUBLIC_KEY

# 4. Deploy
npm run deploy