# 🍭 Documentação do Projeto: Gab's Doces

Este documento detalha toda a arquitetura, fluxo de processos e conexões logísticas do sistema **Gab's Doces**. O projeto é uma solução completa de e-commerce e gestão interna (ERP) integrada.

---

## 🏗️ 1. Arquitetura Geral

O projeto é dividido em três pilares principais:

1.  **Frontend (App Cliente & Admin):** Interface construída em React (Vite) para o consumidor final e para a administração da loja.
2.  **Backend (API Worker):** Um Cloudflare Worker que processa toda a lógica de negócio, autenticação e integrações.
3.  **Banco de Dados (D1):** Banco de dados relacional SQL do Cloudflare onde residem pedidos, estoque, financeiro e configurações.

---

## 📦 2. Estrutura de Dados (Database Schema)

Toda a inteligência do projeto nasce no banco de dados. As tabelas estão interligadas da seguinte forma:

*   **`customers` (Clientes):** Armazena dados de contato e endereço. A chave de ligação é o **Telefone**. Toda vez que um pedido é feito, o sistema busca ou cria um cliente baseado no número informado.
*   **`orders` (Pedidos):** A tabela central. Liga-se a `customers` (quem pediu) e `payments` (como pagou).
*   **`stock` (Estoque):** Controla ingredientes e produtos prontos. Integrado aos pedidos para baixa automática.
*   **`cash_entries` & `expenses` (Financeiro):** Recebe entradas automáticas de pedidos pagos e saídas manuais/agendadas.
*   **`settings` (Configurações):** Onde ficam os dados da loja, Chave PIX, taxas de entrega e status da loja (aberta/fechada).

---

## 🔄 3. Fluxo Logístico do Pedido

### A. Captação (O Fluxo do Cliente)
1.  **Catálogo:** O cliente acessa a `Home.tsx`, que busca os produtos ativos via `/api/catalog`.
2.  **Carrinho:** Os itens são selecionados e armazenados no `CartContext.tsx`.
3.  **Checkout:**
    *   O cliente informa nome, telefone e endereço.
    *   O sistema calcula a entrega (`calculateDelivery`) baseado na distância ou raio configurado.
    *   Ao finalizar, é disparado um `POST /api/orders`.
    *   **Inteligência de Cliente:** O Worker verifica se esse telefone já existe. Se sim, atualiza os dados do cliente; se não, cria um novo "Convidado".

### B. Pagamento (O Coração da Operação)
O fluxo de pagamento é híbrido para garantir que a loja nunca pare:
1.  **MercadoPago:** Se o `MP_ACCESS_TOKEN` estiver configurado, o sistema tenta gerar um pagamento oficial.
2.  **Fallback EMV (PIX Real):** Caso não haja token ou a API falhe, o Worker usa os dados da tabela `settings` (Sua Chave PIX, Nome e Cidade) para construir uma string **PIX EMV** válida localmente.
3.  **QR Code:** O payload gerado é enviado para uma API de renderização, entregando um QR Code scaneável de 300x300px direto na tela do cliente.

### C. Gestão (O Fluxo Admin)
O Admin (`Admin.tsx`) recebe os pedidos em tempo real.
1.  **Recebimento:** O pedido entra como `CREATED`. O Admin ouve um alerta ou vê o badge de "Novo".
2.  **Pipeline de Produção:**
    *   **Confirmar:** Muda para `CONFIRMED`.
    *   **Produzir:** Muda para `PREPARING` (Pode-se usar a `ProducaoTab` para ver o que precisa ser feito no dia).
    *   **Pronto:** Muda para `READY`.
3.  **Logística de Entrega:**
    *   Se for via motoboy, o status vai para `DELIVERING`.
    *   A aba `EntregasTab` agrupa pedidos por **Bairro**, otimizando a rota do entregador.
    *   Link direto com Google Maps para navegação.
4.  **Finalização:** Ao marcar como `DELIVERED`, o sistema:
    *   Confirma o pagamento.
    *   Registra a entrada no `CaixaTab`.
    *   Atualiza o histórico do cliente.

---

## 👥 4. Contas e Cadastro de Clientes

O projeto suporta dois tipos de clientes:
1.  **Guest (Convidado):** Compra apenas informando o telefone. Seus dados são salvos para que o Admin saiba quem ele é em compras futuras.
2.  **User (Cadastrado):** (Em implementação/Expansão) Permite que o cliente acompanhe seus pedidos e salve endereços favoritos.
*   **Integração:** O Admin (`ClientesTab`) permite ver o "LTV" (quanto o cliente já gastou), notas internas sobre preferências e histórico completo de pedidos.

---

## 🛠️ 5. Conexões de Infraestrutura (Como tudo se liga)

*   **Frontend ↔ Backend:** Todas as chamadas usam o `api.ts` que aponta para a URL do Worker.
*   **Baixa de Estoque:** Ao criar um pedido, o Worker pode percorrer os itens e subtrair as quantidades correspondentes na tabela `stock`.
*   **Notificações WhatsApp:** O Admin tem botões que geram links `wa.me` com mensagens pré-configuradas (ex: "Seu pedido de R$ XX saiu para entrega!").
*   **Financeiro Automático:** Pedidos marcados como entregues alimentam o relatório de faturamento diário.

---

## ⚠️ 6. Regras de Ouro para Funcionamento Redondo

1.  **Chave PIX:** Deve estar correta em `Config > PIX` para o QR Code funcionar sem API externa.
2.  **Status da Loja:** Se `settings.store_open` for 0, o catálogo bloqueia compras.
3.  **Sincronização:** O Admin faz polling a cada 20 segundos para garantir que nenhum pedido novo seja perdido se a aba estiver aberta.

---
**Gab's Doces - Sistema Integrado de Confeitaria**
*Relacionamento completo entre Cliente, Pedido, Pagamento e Gestão.*
