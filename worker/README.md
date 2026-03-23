# Gab's Worker — Cloudflare Backend

API completa rodando em Cloudflare Workers + D1 (SQLite edge).

## Estrutura

```
gabs-worker/
├── schema.sql              ← DDL completo (todas as tabelas)
├── wrangler.toml           ← config do Worker
├── package.json
├── tsconfig.json
└── src/
    ├── index.ts            ← roteador principal
    ├── lib/
    │   └── cors.ts         ← helpers de resposta
    └── handlers/
        ├── catalog.ts      ← categorias + produtos
        ├── orders.ts       ← pedidos (create/list/get/status)
        ├── payments.ts     ← MercadoPago PIX + cartão
        ├── webhook.ts      ← webhook MP → confirma pedido
        ├── delivery.ts     ← cálculo de frete por distância
        ├── settings.ts     ← configurações da loja
        └── admin.ts        ← clientes, estoque, caixa, despesas, relatórios
```

---

## Passo a Passo para Fazer Funcionar

### 1. Instalar dependências

```bash
cd gabs-worker
npm install
```

### 2. Criar o banco D1

```bash
npx wrangler d1 create gabs-db
```

Copie o `database_id` gerado e cole no `wrangler.toml`.

### 3. Criar o KV namespace

```bash
npx wrangler kv namespace create CACHE
```

Copie o `id` gerado e cole em `wrangler.toml`.

### 4. Aplicar o schema

```bash
# Banco remoto (produção)
npm run db:migrate

# Banco local (desenvolvimento)
npm run db:migrate:local
```

### 5. Configurar secrets do MercadoPago

```bash
npx wrangler secret put MP_ACCESS_TOKEN
# Cole o Access Token quando perguntado

npx wrangler secret put MP_PUBLIC_KEY
# Cole a Public Key quando perguntado

npx wrangler secret put MP_WEBHOOK_SECRET
# Qualquer string secreta para validar webhook
```

### 6. Rodar local

```bash
npm run dev
# API disponível em http://localhost:8787
```

### 7. Deploy em produção

```bash
npm run deploy
# URL gerada: https://gabs-worker.SEU_USUARIO.workers.dev
```

### 8. Configurar o frontend

No `.env` do projeto React:
```
VITE_API_BASE_URL=https://gabs-worker.SEU_USUARIO.workers.dev
```

### 9. Configurar webhook do MercadoPago

No painel do MercadoPago, cadastre a URL:
```
https://gabs-worker.SEU_USUARIO.workers.dev/webhooks/mercadopago
```
Evento: `payment`

---

## Rotas da API

### Catálogo
| Método | Rota | Descrição |
|--------|------|-----------|
| GET  | `/api/catalog` | Categorias + produtos |
| POST | `/api/catalog/categories` | Criar/editar categoria |
| POST | `/api/catalog/products` | Criar/editar produto |
| DELETE | `/api/catalog/products/:id` | Excluir produto |
| PATCH | `/api/catalog/products/:id/availability` | Marcar esgotado |

### Pedidos
| Método | Rota | Descrição |
|--------|------|-----------|
| GET  | `/api/orders?date=YYYY-MM-DD` | Listar pedidos por data |
| POST | `/api/orders` | Criar pedido |
| GET  | `/api/orders/:id` | Detalhes do pedido |
| PATCH | `/api/orders/:id/status` | Atualizar status |
| PATCH | `/api/orders/batch-status` | Atualizar vários de uma vez |

### Pagamentos
| Método | Rota | Descrição |
|--------|------|-----------|
| GET  | `/api/mp/public-key` | Public key para o frontend |
| POST | `/api/payments/pix` | Gerar QR Code PIX |
| POST | `/api/payments/card` | Pagamento com cartão |
| POST | `/webhooks/mercadopago` | Webhook automático |

### Admin
| Módulo | Rotas |
|--------|-------|
| Clientes | `GET/POST /api/customers` |
| Estoque | `GET/POST /api/stock`, `PATCH /api/stock/:id/deduct` |
| Caixa | `GET/POST /api/cash` |
| Despesas | `GET/POST /api/expenses` |
| Relatórios | `GET /api/reports/summary`, `/daily`, `/top-products` |
| Configurações | `GET/POST /api/settings` |
| Entrega | `POST /api/delivery/calculate` |

---

## Fluxo do Pagamento PIX

1. Frontend cria pedido → `POST /api/orders` → recebe `{ id, amount_cents }`
2. Frontend solicita PIX → `POST /api/payments/pix` → recebe QR Code
3. Cliente paga no app do banco
4. MercadoPago chama o webhook → `/webhooks/mercadopago`
5. Worker confirma pagamento → muda status do pedido para `CONFIRMED`
6. Frontend polling em `GET /api/orders/:id` detecta mudança
