# D1 Database Migrations

## Setup (first time)

### 1. Install wrangler
```bash
npm install -g wrangler
wrangler login
```

### 2. Create the D1 database
```bash
cd worker
npm install
wrangler d1 create gabs-db
# Copy the `database_id` output into wrangler.toml → [[d1_databases]].database_id
```

### 3. Create a KV namespace (for cache)
```bash
wrangler kv:namespace create CACHE
# Copy the `id` output into wrangler.toml → [[kv_namespaces]].id
```

### 4. Apply migrations (local dev)
```bash
npm run migrate:local
```

### 5. Apply migrations (production)
```bash
npm run migrate:remote
```

---

## Set Secrets (production)

```bash
wrangler secret put MP_ACCESS_TOKEN
# Paste your Mercado Pago ACCESS TOKEN (sandbox or prod)

wrangler secret put MP_PUBLIC_KEY
# Paste your Mercado Pago PUBLIC KEY

wrangler secret put MP_WEBHOOK_SECRET
# Paste the secret generated on the MP Webhooks dashboard
```

Set in wrangler.toml `[vars]`:
- `FRONT_BASE_URL` = your Vite frontend URL (e.g., https://gabs.pages.dev)
- `API_BASE_URL` = your Worker URL (e.g., https://gabs-api.YOUR.workers.dev)

---

## Dev workflow

Terminal 1 — start Worker locally:
```bash
cd worker
npm run dev
# Runs on http://localhost:8787
```

Terminal 2 — start frontend:
```bash
cd ..
npm run dev
# Runs on http://localhost:3000
```

---

## Deploy to production

```bash
cd worker
npm run deploy
```
