import { useEffect, useState, useMemo } from 'react';
import { api } from '../../services/api';
import {
  Truck, MapPin, Phone, CheckCircle, Clock,
  MessageCircle, Package, RefreshCw, Navigation,
  ChevronDown, ChevronUp, Map, List
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// ─── Helpers ──────────────────────────────────────────────────────────────────
function openWhatsApp(phone: string, message: string) {
  const clean = phone?.replace(/\D/g, '') || '';
  const num = clean.startsWith('55') ? clean : `55${clean}`;
  window.open(`https://wa.me/${num}?text=${encodeURIComponent(message)}`, '_blank');
}

function openMaps(address: string) {
  window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`, '_blank');
}

function extractNeighborhood(address: string): string {
  if (!address) return 'Sem bairro';
  // Try to extract a neighborhood-like segment
  const parts = address.split(',');
  if (parts.length >= 2) return parts[1]?.trim() || parts[0]?.trim();
  return parts[0]?.trim() || 'Outros';
}

// ─── Delivery Card ────────────────────────────────────────────────────────────
function DeliveryCard({ order, onDeliver, onRefresh }: {
  key?: any;
  order: any;
  onDeliver: (id: string) => Promise<void>;
  onRefresh: (showSpinner?: boolean) => void | Promise<void>;
}) {
  const [delivering, setDelivering] = useState(false);
  const isDelivered = order.status === 'DELIVERED' || order.status === 'delivered';
  const isOnRoute = order.status === 'DELIVERING';
  const fmt = (v: number) => (v || 0).toFixed(2).replace('.', ',');

  const handleDeliver = async () => {
    setDelivering(true);
    try {
      await onDeliver(order.id);
      onRefresh();
    } finally {
      setDelivering(false);
    }
  };

  const whatsMsg = `Olá ${order.customer_name || ''}! 🛵 Seu pedido está a caminho. Chegando em breve! 💖`;
  const deliveredMsg = `Olá ${order.customer_name || ''}! ✅ Seu pedido foi entregue! Obrigada pela preferência. Bom proveito! 🍭`;

  return (
    <div className={`bg-white rounded-2xl border p-4 transition-all ${
      isDelivered
        ? 'border-green-200 bg-green-50 opacity-70'
        : isOnRoute
          ? 'border-purple-300 shadow-md'
          : 'border-gray-100 shadow-sm'
    }`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
            <span className="font-black text-gray-800 text-sm">
              #{(order.id || '').toString().toUpperCase().slice(-6)}
            </span>
            {isDelivered && (
              <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-bold">✅ Entregue</span>
            )}
            {isOnRoute && (
              <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full font-bold animate-pulse">🛵 Em Rota</span>
            )}
          </div>

          <p className="font-bold text-gray-800">{order.customer_name}</p>

          <div className="flex items-center gap-1.5 text-xs text-gray-500 mt-1">
            <Phone size={11} />
            <span>{order.customer_phone || '—'}</span>
          </div>

          <button
            onClick={() => order.address && openMaps(order.address)}
            className="flex items-start gap-1 text-xs text-blue-600 hover:text-blue-800 mt-1.5 text-left"
          >
            <MapPin size={11} className="mt-0.5 shrink-0" />
            <span className="underline underline-offset-1">{order.address || 'Endereço não informado'}</span>
          </button>

          {order.items?.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2">
              {order.items.map((item: any, i: number) => (
                <span key={i} className="text-xs bg-pink-50 text-pink-700 px-2 py-0.5 rounded-full">
                  {item.quantity}× {item.name || item.id}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="text-right shrink-0">
          <p className="text-lg font-black text-pink-600">R$ {fmt(order.amount || (order.amount_cents || 0) / 100)}</p>
          <p className="text-xs text-gray-400 mt-0.5">{order.payment_method || 'PIX'}</p>
        </div>
      </div>

      {/* Notes */}
      {order.notes && (
        <p className="text-xs bg-yellow-50 border border-yellow-200 text-yellow-700 rounded-lg px-3 py-1.5 mt-3">
          📝 {order.notes}
        </p>
      )}

      {/* Actions */}
      {!isDelivered && (
        <div className="flex items-center gap-2 mt-3 flex-wrap">
          {order.customer_phone && (
            <>
              <button
                onClick={() => openWhatsApp(order.customer_phone, whatsMsg)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-green-500 hover:bg-green-600 text-white rounded-xl text-xs font-bold transition-colors"
              >
                <MessageCircle size={13} /> Avisar Saída
              </button>
            </>
          )}

          <button
            onClick={() => order.address && openMaps(order.address)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-xl text-xs font-bold transition-colors border border-blue-200"
          >
            <Navigation size={13} /> Ver Rota
          </button>

          <button
            onClick={handleDeliver}
            disabled={delivering}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-xl text-xs font-bold transition-colors disabled:opacity-50 ml-auto"
          >
            {delivering
              ? <RefreshCw size={13} className="animate-spin" />
              : <CheckCircle size={13} />
            }
            Marcar Entregue
          </button>
        </div>
      )}

      {isDelivered && order.customer_phone && (
        <button
          onClick={() => openWhatsApp(order.customer_phone, deliveredMsg)}
          className="mt-3 flex items-center gap-1.5 px-3 py-1.5 bg-green-100 text-green-700 hover:bg-green-200 rounded-xl text-xs font-bold transition-colors"
        >
          <MessageCircle size={13} /> Mensagem de confirmação
        </button>
      )}
    </div>
  );
}

// ─── Grupo por Bairro ─────────────────────────────────────────────────────────
function NeighborhoodGroup({ neighborhood, orders, onDeliver, onRefresh }: {
  key?: any;
  neighborhood: string;
  orders: any[];
  onDeliver: (id: string) => Promise<void>;
  onRefresh: (showSpinner?: boolean) => void | Promise<void>;
}) {
  const [open, setOpen] = useState(true);
  const delivered = orders.filter(o => o.status === 'DELIVERED' || o.status === 'delivered').length;
  const total = orders.length;
  const allDone = delivered === total;
  const fmt = (v: number) => v.toFixed(2).replace('.', ',');
  const totalValue = orders.reduce((s, o) => s + (o.amount || (o.amount_cents || 0) / 100), 0);

  return (
    <div className={`rounded-2xl border overflow-hidden ${allDone ? 'border-green-200 bg-green-50' : 'border-gray-200 bg-white'} shadow-sm`}>
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between p-4 hover:bg-gray-50 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${allDone ? 'bg-green-100' : 'bg-purple-100'}`}>
            <MapPin size={16} className={allDone ? 'text-green-600' : 'text-purple-600'} />
          </div>
          <div className="text-left">
            <p className="font-black text-gray-800">{neighborhood}</p>
            <p className="text-xs text-gray-500">
              {delivered}/{total} entregue{delivered !== 1 ? 's' : ''} · R$ {fmt(totalValue)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {allDone && <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-bold">✅ Completo</span>}
          <div className="w-16 h-1.5 bg-gray-200 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${allDone ? 'bg-green-500' : 'bg-purple-500'}`}
              style={{ width: `${(delivered / total) * 100}%` }}
            />
          </div>
          {open ? <ChevronUp size={16} className="text-gray-400" /> : <ChevronDown size={16} className="text-gray-400" />}
        </div>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="p-4 pt-0 space-y-3">
              {orders.map(order => (
                <DeliveryCard
                  key={order.id}
                  order={order}
                  onDeliver={onDeliver}
                  onRefresh={onRefresh}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Tab Principal ───────────────────────────────────────────────────────────
export default function EntregasTab() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState(new Date().toISOString().slice(0, 10));
  const [view, setView] = useState<'bairro' | 'lista'>('bairro');

  const load = async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      // Always fetch all orders — filter delivery vs pickup client-side
      const data = await api.getOrders(dateFilter ? { date: dateFilter } : {});
      setOrders(data || []);
    } catch (error) {
      alert('Ocorreu um erro ao carregar as entregas. Verifique a conexão.');
    } finally { if (showSpinner) setLoading(false); }
  };

  useEffect(() => {
    load();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') {
        api.getOrders(dateFilter ? { date: dateFilter } : {}).then(data => {
          if (data) setOrders(data as any[]);
        }).catch(() => {});
      }
    }, 30000);
    return () => clearInterval(t);
  }, [dateFilter]);

  const handleDeliver = async (id: string) => {
    try {
      await api.updateOrderStatus(id, 'DELIVERED');
      load(false);
    } catch (error) {
      alert('Falha ao confirmar entrega. Tente novamente.');
      throw error;
    }
  };

  // ─ Derivações
  const deliveryOrders = orders.filter(o => o.delivery_type !== 'pickup');
  const pickupOrders = orders.filter(o => o.delivery_type === 'pickup');
  const pending = deliveryOrders.filter(o => !['DELIVERED', 'CANCELED'].includes(o.status?.toUpperCase() || ''));
  const delivered = deliveryOrders.filter(o => o.status === 'DELIVERED');

  // Group by neighborhood
  const byNeighborhood = useMemo(() => {
    const groups: Record<string, any[]> = {};
    const relevant = deliveryOrders.filter(o => o.status !== 'CANCELED');
    for (const order of relevant) {
      const n = extractNeighborhood(order.address || '');
      if (!groups[n]) groups[n] = [];
      groups[n].push(order);
    }
    return groups;
  }, [orders]);

  const totalRoute = deliveryOrders.filter(o => !['DELIVERED', 'CANCELED'].includes(o.status?.toUpperCase() || '')).reduce((s, o) => s + (o.amount || (o.amount_cents || 0) / 100), 0);
  const fmt = (v: number) => v.toFixed(2).replace('.', ',');

  // Open all addresses in Google Maps
  const openAllAddresses = () => {
    const addresses = pending.map(o => o.address).filter(Boolean);
    if (!addresses.length) return;
    const dest = addresses.map(a => encodeURIComponent(a)).join('/');
    window.open(`https://www.google.com/maps/dir/${dest}`, '_blank');
  };

  // Print delivery list
  const printList = () => {
    const lines = pending.map(o =>
      `□  ${o.customer_name} | ${o.customer_phone} | ${o.address}\n   Itens: ${o.items?.map((i: any) => `${i.quantity}x ${i.name || i.id}`).join(', ') || '—'}\n   Valor: R$ ${fmt(o.amount || (o.amount_cents || 0) / 100)} · ${o.payment_method || 'PIX'}`
    ).join('\n\n');

    const html = `<html><body style="font-family:sans-serif;font-size:14px;padding:20px">
      <h2>📦 Lista de Entregas — ${new Date().toLocaleDateString('pt-BR')}</h2>
      <p><strong>${pending.length} entregas · Total: R$ ${fmt(totalRoute)}</strong></p>
      <hr/><pre style="font-size:13px;line-height:1.8">${lines}</pre></body></html>`;

    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.print(); }
  };

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <h2 className="text-2xl font-extrabold text-gray-800 flex items-center gap-2">
          <Truck className="text-pink-500" /> Entregas
        </h2>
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
        <div className="bg-purple-50 border border-purple-200 rounded-xl p-3">
          <p className="text-xs text-purple-600 font-bold mb-1">🛵 Pendentes</p>
          <p className="text-2xl font-black text-purple-700">{pending.length}</p>
        </div>
        <div className="bg-green-50 border border-green-200 rounded-xl p-3">
          <p className="text-xs text-green-600 font-bold mb-1">✅ Entregues</p>
          <p className="text-2xl font-black text-green-700">{delivered.length}</p>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
          <p className="text-xs text-blue-600 font-bold mb-1">🏠 Retiradas</p>
          <p className="text-2xl font-black text-blue-700">{pickupOrders.length}</p>
        </div>
        <div className="bg-pink-50 border border-pink-200 rounded-xl p-3">
          <p className="text-xs text-pink-600 font-bold mb-1">💰 A Receber</p>
          <p className="text-xl font-black text-pink-700">R$ {fmt(totalRoute)}</p>
        </div>
      </div>

      {/* Quick actions */}
      {pending.length > 0 && (
        <div className="flex gap-2 mb-5 flex-wrap">
          <button
            onClick={openAllAddresses}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold transition-colors"
          >
            <Map size={15} /> Rota Completa no Maps
          </button>
          <button
            onClick={printList}
            className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-sm font-bold transition-colors"
          >
            <List size={15} /> Imprimir Lista
          </button>
        </div>
      )}

      {/* View toggle */}
      <div className="flex bg-gray-100 rounded-xl p-1 gap-1 w-fit mb-5">
        {[
          { key: 'bairro', label: '🗺 Por Bairro' },
          { key: 'lista', label: '📋 Lista' },
        ].map(v => (
          <button
            key={v.key}
            onClick={() => setView(v.key as any)}
            className={`px-3 py-1.5 rounded-lg text-sm font-bold transition-all ${
              view === v.key ? 'bg-white shadow text-pink-600' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin w-8 h-8 border-4 border-pink-500 border-t-transparent rounded-full" />
        </div>
      ) : (
        <>
          {/* By Neighborhood */}
          {view === 'bairro' && (
            <div className="space-y-4">
              {Object.entries(byNeighborhood).length === 0 && (
                <div className="text-center py-16 text-gray-400">
                  <Truck size={48} className="mx-auto mb-4 opacity-30" />
                  <p className="font-medium">Nenhuma entrega para esta data</p>
                </div>
              )}
              {Object.entries(byNeighborhood)
                .sort(([, a], [, b]) => {
                  // Neighborhoods with pending orders first
                  const aPending = (a as any[]).filter(o => o.status !== 'DELIVERED').length;
                  const bPending = (b as any[]).filter(o => o.status !== 'DELIVERED').length;
                  return bPending - aPending;
                })
                .map(([neighborhood, nOrders]) => (
                  <NeighborhoodGroup
                    key={neighborhood}
                    neighborhood={neighborhood}
                    orders={nOrders as any[]}
                    onDeliver={handleDeliver}
                    onRefresh={load}
                  />
                ))
              }
            </div>
          )}

          {/* List view */}
          {view === 'lista' && (
            <div className="space-y-3">
              {deliveryOrders.filter(o => o.status !== 'CANCELED').map(order => (
                <DeliveryCard
                  key={order.id}
                  order={order}
                  onDeliver={handleDeliver}
                  onRefresh={(s?: boolean) => load(s)}
                />
              ))}
              {deliveryOrders.length === 0 && (
                <div className="text-center py-16 text-gray-400">
                  <Truck size={48} className="mx-auto mb-4 opacity-30" />
                  <p>Nenhuma entrega encontrada</p>
                </div>
              )}
            </div>
          )}

          {/* Pickup section */}
          {pickupOrders.length > 0 && (
            <div className="mt-8">
              <h3 className="font-bold text-gray-700 mb-3 flex items-center gap-2">
                <Package size={16} /> Retiradas no Local ({pickupOrders.length})
              </h3>
              <div className="space-y-2">
                {pickupOrders.map(order => (
                  <div key={order.id} className={`bg-white border rounded-xl p-4 flex items-center justify-between gap-3 ${
                    order.status === 'DELIVERED' ? 'border-green-200 bg-green-50 opacity-70' : 'border-gray-100'
                  }`}>
                    <div>
                      <p className="font-bold text-gray-800">{order.customer_name}</p>
                      <p className="text-xs text-gray-500">{order.customer_phone}</p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {order.items?.map((item: any, i: number) => (
                          <span key={i} className="text-xs bg-pink-50 text-pink-700 px-2 py-0.5 rounded-full">
                            {item.quantity}× {item.name || item.id}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-black text-pink-600">R$ {fmt(order.amount || 0)}</p>
                      {order.status !== 'DELIVERED' && (
                        <button
                          onClick={async () => { await api.updateOrderStatus(order.id, 'DELIVERED'); load(false); }}
                          className="mt-2 text-xs bg-green-500 text-white px-3 py-1.5 rounded-lg font-bold hover:bg-green-600"
                        >
                          ✅ Retirado
                        </button>
                      )}
                      {order.status === 'DELIVERED' && (
                        <span className="text-xs text-green-600 font-bold">✅ Retirado</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
