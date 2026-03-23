import { useEffect, useState, useMemo } from 'react';
import { api } from '../../services/api';
import {
  FlaskConical, ShoppingBag, CheckSquare, AlertTriangle,
  RefreshCw, Plus, Minus, Target, TrendingUp, Package
} from 'lucide-react';

// ─── Tipos ────────────────────────────────────────────────────────────────────
interface ProductionItem {
  productId: string;
  productName: string;
  orderedQty: number;       // Total pedido por clientes
  productionQty: number;    // Quanto vai produzir (editável)
  availableQty: number;     // Quantidade disponível em estoque
  unit: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmt(v: number) { return (v || 0).toFixed(2).replace('.', ','); }

// ─── Item de Produção ─────────────────────────────────────────────────────────
function ProductionRow({
  item,
  onChange,
}: {
  item: ProductionItem;
  onChange: (productId: string, qty: number) => void;
  [key: string]: any;
}) {
  const surplus = item.productionQty - item.orderedQty;
  const isShort = item.productionQty < item.orderedQty;
  const isExact = item.productionQty === item.orderedQty;

  return (
    <div className={`bg-white rounded-2xl border p-4 transition-all ${
      isShort ? 'border-red-200 bg-red-50' : isExact ? 'border-teal-200' : 'border-gray-100'
    } shadow-sm`}>
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <p className="font-bold text-gray-800">{item.productName}</p>
            {isShort && (
              <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                <AlertTriangle size={11} /> Produção insuficiente!
              </span>
            )}
            {isExact && (
              <span className="text-xs bg-teal-100 text-teal-700 px-2 py-0.5 rounded-full font-bold">✅ Exato</span>
            )}
            {surplus > 0 && (
              <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-bold">
                +{surplus} sobra
              </span>
            )}
          </div>

          <div className="flex items-center gap-4 text-xs text-gray-500">
            <span className="flex items-center gap-1">
              <ShoppingBag size={11} />
              <strong className="text-gray-700">{item.orderedQty}</strong> pedidos
            </span>
            {item.availableQty > 0 && (
              <span className="flex items-center gap-1">
                <Package size={11} />
                <strong className="text-gray-700">{item.availableQty}</strong> em estoque
              </span>
            )}
          </div>
        </div>

        {/* Quantity control */}
        <div className="flex items-center gap-3">
          <div className="text-right mr-2">
            <p className="text-xs text-gray-500">Produzir</p>
            <p className={`text-2xl font-black ${isShort ? 'text-red-600' : 'text-gray-800'}`}>
              {item.productionQty}
            </p>
            <p className="text-xs text-gray-400">{item.unit}</p>
          </div>
          <div className="flex flex-col gap-1">
            <button
              onClick={() => onChange(item.productId, item.productionQty + 1)}
              className="w-9 h-9 rounded-xl bg-pink-100 hover:bg-pink-200 flex items-center justify-center text-pink-700 font-black transition-colors"
            >
              +
            </button>
            <button
              onClick={() => onChange(item.productId, Math.max(0, item.productionQty - 1))}
              className="w-9 h-9 rounded-xl bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 font-black transition-colors"
            >
              −
            </button>
          </div>
        </div>
      </div>

      {/* Progress bar */}
      <div className="mt-3">
        <div className="flex items-center justify-between text-xs text-gray-400 mb-1">
          <span>Cobertura dos pedidos</span>
          <span>{Math.min(100, Math.round((item.productionQty / Math.max(1, item.orderedQty)) * 100))}%</span>
        </div>
        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${isShort ? 'bg-red-400' : 'bg-teal-400'}`}
            style={{ width: `${Math.min(100, (item.productionQty / Math.max(1, item.orderedQty)) * 100)}%` }}
          />
        </div>
      </div>
    </div>
  );
}

// ─── Tab principal ────────────────────────────────────────────────────────────
export default function ProducaoTab() {
  const [orders, setOrders] = useState<any[]>([]);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [stock, setStock] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState(new Date().toISOString().slice(0, 10));
  const [productionQtys, setProductionQtys] = useState<Record<string, number>>({});
  const [saved, setSaved] = useState(false);

  const load = async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const [o, c, s, plan] = await Promise.all([
        api.getOrders(dateFilter ? { date: dateFilter } : {}),
        api.getCatalog(),
        api.getStock(),
        api.getProductionPlan(dateFilter || new Date().toISOString().slice(0, 10)),
      ]);
      setOrders(o || []);
      setCatalog(c || []);
      setStock(s || []);
      // Restore saved plan quantities
      if (plan?.items?.length) {
        const restored: Record<string, number> = {};
        for (const item of plan.items) {
          restored[item.name] = item.quantity;
        }
        setProductionQtys(prev => ({ ...prev, ...restored }));
      }
    } finally { if (showSpinner) setLoading(false); }
  };

  useEffect(() => { load(); }, [dateFilter]);

  // ─ Calcular demanda por produto a partir dos pedidos confirmados
  const demandMap = useMemo(() => {
    const map: Record<string, { name: string; qty: number }> = {};
    const activeOrders = orders.filter(o =>
      !['CANCELED', 'DELIVERED'].includes(o.status?.toUpperCase() || '')
    );
    for (const order of activeOrders) {
      for (const item of order.items || []) {
        const key = item.name || item.id;
        if (!map[key]) map[key] = { name: key, qty: 0 };
        map[key].qty += item.quantity || 1;
      }
    }
    return map;
  }, [orders]);

  // ─ Construir items de produção
  const productionItems: ProductionItem[] = useMemo(() => {
    const items: ProductionItem[] = [];
    const seen = new Set<string>();

    // From demand
    for (const [key, demand] of Object.entries(demandMap) as [string, {name: string, qty: number}][]) {
      if (seen.has(key)) continue;
      seen.add(key);
      const stockItem = stock.find(s => s.name?.toLowerCase() === key.toLowerCase());
      items.push({
        productId: key,
        productName: demand.name,
        orderedQty: demand.qty,
        productionQty: productionQtys[key] ?? demand.qty,
        availableQty: stockItem ? parseFloat(stockItem.quantity) : 0,
        unit: stockItem?.unit || 'un',
      });
    }

    // From catalog (all products not yet in demand)
    for (const cat of catalog) {
      for (const prod of cat.items || []) {
        if (seen.has(prod.name || prod.id)) continue;
        seen.add(prod.name || prod.id);
        items.push({
          productId: prod.name || prod.id,
          productName: prod.name || prod.id,
          orderedQty: 0,
          productionQty: productionQtys[prod.name || prod.id] ?? 0,
          availableQty: 0,
          unit: 'un',
        });
      }
    }

    return items;
  }, [demandMap, catalog, stock, productionQtys]);

  const handleChange = (productId: string, qty: number) => {
    setProductionQtys(prev => ({ ...prev, [productId]: qty }));
    setSaved(false);
  };

  const autoFill = () => {
    const map: Record<string, number> = {};
    for (const item of productionItems) {
      map[item.productId] = Math.max(item.orderedQty, item.productionQty);
    }
    setProductionQtys(map);
    setSaved(false);
  };

  const savePlan = async () => {
    // 1. Persist plan to backend (KV, 7-day TTL)
    const planItems = productionItems
      .filter(i => (productionQtys[i.productId] ?? i.productionQty) > 0)
      .map(i => ({
        name: i.productName,
        quantity: productionQtys[i.productId] ?? i.productionQty,
        unit: i.unit || 'un',
      }));
    await api.saveProductionPlan(
      dateFilter || new Date().toISOString().slice(0, 10),
      planItems
    );

    // 2. Update stock quantities WITHOUT overwriting cost_price or category
    for (const item of productionItems) {
      const qty = productionQtys[item.productId] ?? item.orderedQty;
      if (qty > 0) {
        const existing = stock.find(s => s.name?.toLowerCase() === item.productName.toLowerCase());
        await api.saveStockItem({
          ...(existing ? {
            id: existing.id,
            cost_price: String((existing.cost_price || 0) / 100), // preserve existing cost
            category: existing.category || 'Produção',
          } : {
            cost_price: '0',
            category: 'Produção',
          }),
          name: item.productName,
          quantity: String(qty),
          min_quantity: String(Math.max(1, item.orderedQty)),
          unit: item.unit || 'un',
        });
      }
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
    load(false);
  };

  // ─ Summaries
  const totalOrdered = productionItems.reduce((s, i) => s + i.orderedQty, 0);
  const totalProduction = productionItems.reduce((s, i) => s + i.productionQty, 0);
  const itemsShort = productionItems.filter(i => i.productionQty < i.orderedQty && i.orderedQty > 0);

  const today = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h2 className="text-2xl font-extrabold text-gray-800 flex items-center gap-2">
            <FlaskConical className="text-pink-500" /> Produção do Dia
          </h2>
          <p className="text-sm text-gray-500 mt-0.5 capitalize">{today}</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={dateFilter}
            onChange={e => setDateFilter(e.target.value)}
            className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none"
          />
          <button onClick={() => load(true)} className="bg-pink-50 text-pink-600 px-3 py-2 rounded-xl text-sm font-bold hover:bg-pink-100">
            <RefreshCw size={15} />
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <div className="bg-pink-50 border border-pink-200 rounded-xl p-3">
          <p className="text-xs text-pink-600 font-bold mb-1">📦 Pedidos Ativos</p>
          <p className="text-2xl font-black text-pink-700">
            {orders.filter(o => !['CANCELED', 'DELIVERED'].includes(o.status?.toUpperCase() || '')).length}
          </p>
        </div>
        <div className="bg-orange-50 border border-orange-200 rounded-xl p-3">
          <p className="text-xs text-orange-600 font-bold mb-1">🍭 Total Pedido</p>
          <p className="text-2xl font-black text-orange-700">{totalOrdered} un</p>
        </div>
        <div className="bg-teal-50 border border-teal-200 rounded-xl p-3">
          <p className="text-xs text-teal-600 font-bold mb-1">🏭 Plano de Produção</p>
          <p className="text-2xl font-black text-teal-700">{totalProduction} un</p>
        </div>
        <div className={`border rounded-xl p-3 ${itemsShort.length > 0 ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'}`}>
          <p className={`text-xs font-bold mb-1 ${itemsShort.length > 0 ? 'text-red-600' : 'text-green-600'}`}>
            {itemsShort.length > 0 ? '⚠️ Atenção' : '✅ Status'}
          </p>
          <p className={`text-sm font-black ${itemsShort.length > 0 ? 'text-red-700' : 'text-green-700'}`}>
            {itemsShort.length > 0 ? `${itemsShort.length} item(ns) curto(s)` : 'Produção OK'}
          </p>
        </div>
      </div>

      {/* Alerts */}
      {itemsShort.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-5 flex items-start gap-3">
          <AlertTriangle className="text-red-500 shrink-0 mt-0.5" size={18} />
          <div>
            <p className="font-bold text-red-700">Produção insuficiente para cobrir todos os pedidos!</p>
            <p className="text-sm text-red-600 mt-1">
              {itemsShort.map(i => `${i.productName} (pedido: ${i.orderedQty}, planejado: ${i.productionQty})`).join(' · ')}
            </p>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2 mb-5 flex-wrap">
        <button
          onClick={autoFill}
          className="flex items-center gap-2 px-4 py-2 bg-teal-500 hover:bg-teal-600 text-white rounded-xl text-sm font-bold transition-colors"
        >
          <Target size={15} /> Preencher com Demanda
        </button>
        <button
          onClick={savePlan}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-colors ${
            saved
              ? 'bg-green-100 text-green-700 border border-green-300'
              : 'bg-pink-500 hover:bg-pink-600 text-white'
          }`}
        >
          {saved ? '✅ Salvo!' : '💾 Salvar Plano no Estoque'}
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin w-8 h-8 border-4 border-pink-500 border-t-transparent rounded-full" />
        </div>
      ) : (
        <>
          {/* Production items - prioritize those with demand */}
          <div className="space-y-3">
            {/* With demand first */}
            {productionItems.filter(i => i.orderedQty > 0).length > 0 && (
              <>
                <h3 className="text-xs font-bold uppercase text-gray-400 mt-2 mb-1">🔴 Com pedidos em aberto</h3>
                {productionItems
                  .filter(i => i.orderedQty > 0)
                  .sort((a, b) => b.orderedQty - a.orderedQty)
                  .map((item: any) => (
                    <ProductionRow key={item.productId} item={item} onChange={handleChange} />
                  ))
                }
              </>
            )}

            {/* Without demand */}
            {productionItems.filter(i => i.orderedQty === 0).length > 0 && (
              <>
                <h3 className="text-xs font-bold uppercase text-gray-400 mt-4 mb-1">📋 Outros produtos</h3>
                {productionItems
                  .filter(i => i.orderedQty === 0)
                  .map((item: any) => (
                    <ProductionRow key={item.productId} item={item} onChange={handleChange} />
                  ))
                }
              </>
            )}
          </div>

          {productionItems.length === 0 && (
            <div className="text-center py-16 text-gray-400">
              <FlaskConical size={48} className="mx-auto mb-4 opacity-30" />
              <p className="font-medium">Nenhum produto no catálogo</p>
              <p className="text-sm mt-1">Adicione produtos no Catálogo primeiro</p>
            </div>
          )}

          {/* Summary box */}
          {productionItems.filter(i => i.productionQty > 0).length > 0 && (
            <div className="mt-6 bg-gradient-to-r from-pink-500 to-rose-400 rounded-2xl p-5 text-white">
              <h3 className="font-black text-lg mb-3">📋 Resumo da Produção</h3>
              <div className="space-y-1.5">
                {productionItems
                  .filter(i => i.productionQty > 0)
                  .map(item => (
                    <div key={item.productId} className="flex items-center justify-between text-sm">
                      <span className="font-medium opacity-90">{item.productName}</span>
                      <div className="flex items-center gap-3">
                        {item.orderedQty > 0 && (
                          <span className="opacity-70 text-xs">{item.orderedQty} pedidos</span>
                        )}
                        <span className="font-black text-base">{item.productionQty} un</span>
                      </div>
                    </div>
                  ))
                }
                <div className="border-t border-white/30 pt-2 mt-2 flex justify-between font-black">
                  <span>TOTAL</span>
                  <span>{totalProduction} unidades</span>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
