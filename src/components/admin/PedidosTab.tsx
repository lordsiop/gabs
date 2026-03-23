import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import {
  ShoppingBag, Clock, CheckCircle, XCircle, Truck,
  MessageCircle, RefreshCw, AlertCircle,
  MapPin, Phone, Filter, Bell, ChevronDown,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export const STATUS_PIPELINE = [
  { key: 'CREATED',    label: 'Recebido',        color: 'bg-blue-100 text-blue-700 border-blue-200',      dot: 'bg-blue-400' },
  { key: 'CONFIRMED',  label: 'Confirmado',       color: 'bg-indigo-100 text-indigo-700 border-indigo-200', dot: 'bg-indigo-400' },
  { key: 'PREPARING',  label: 'Em Produção',      color: 'bg-orange-100 text-orange-700 border-orange-200', dot: 'bg-orange-400' },
  { key: 'READY',      label: 'Pronto',           color: 'bg-teal-100 text-teal-700 border-teal-200',       dot: 'bg-teal-400' },
  { key: 'DELIVERING', label: 'Saiu p/ Entrega',  color: 'bg-purple-100 text-purple-700 border-purple-200', dot: 'bg-purple-400' },
  { key: 'DELIVERED',  label: 'Entregue',         color: 'bg-green-100 text-green-700 border-green-200',    dot: 'bg-green-400' },
  { key: 'CANCELED',   label: 'Cancelado',        color: 'bg-red-100 text-red-700 border-red-200',          dot: 'bg-red-400' },
];
const STATUS_MAP = Object.fromEntries(STATUS_PIPELINE.map(s => [s.key, s]));

// Next logical step for each status
const NEXT_STATUS: Record<string, { key: string; label: string; emoji: string; color: string }> = {
  CONFIRMED:  { key: 'PREPARING',  label: 'Iniciar Produção',   emoji: '🍧', color: 'bg-orange-500 hover:bg-orange-600 text-white' },
  PREPARING:  { key: 'READY',      label: 'Marcar Pronto',      emoji: '✅', color: 'bg-teal-500 hover:bg-teal-600 text-white' },
  READY:      { key: 'DELIVERING', label: 'Saiu p/ Entrega',    emoji: '🛵', color: 'bg-purple-500 hover:bg-purple-600 text-white' },
  DELIVERING: { key: 'DELIVERED',  label: 'Confirmar Entrega',  emoji: '🎉', color: 'bg-green-500 hover:bg-green-600 text-white' },
};
const NEXT_STATUS_PICKUP: Record<string, { key: string; label: string; emoji: string; color: string }> = {
  ...NEXT_STATUS,
  READY: { key: 'DELIVERED', label: 'Confirmar Retirada', emoji: '🎉', color: 'bg-green-500 hover:bg-green-600 text-white' },
};

function buildWhatsAppMessage(order: any, status: string): string {
  const name = order.customer_name || 'cliente';
  const id = (order.id || '').toString().toUpperCase().slice(-6);
  const total = (order.amount || (order.amount_cents || 0) / 100).toFixed(2).replace('.', ',');
  const items = (order.items || []).map((i: any) => `${i.quantity}x ${i.name}`).join(', ');
  
  const msgs: Record<string, string> = {
    CONFIRMED:  `Olá ${name}! \u{1F36D} Seu pedido #${id} foi confirmado! Vou preparar com carinho. \u{1F496}\n\n\u{1F36C} Itens: ${items}\n\u{1F4B0} Total: R$ ${total}`,
    PREPARING:  `Olá ${name}! \u{1F367} Seu pedido #${id} está sendo preparado agora!`,
    READY:      `Olá ${name}! \u{2705} Seu pedido #${id} está PRONTO! \u{1F6F5}\n\n\u{1F36C} Itens: ${items}\n\u{1F4B0} Total: R$ ${total}`,
    DELIVERING: `Olá ${name}! \u{1F6F5} Seu pedido #${id} saiu para entrega!`,
    DELIVERED:  `Olá ${name}! \u{1F389} Seu pedido #${id} foi entregue! Obrigada pela preferência! \u{1F36D}\n\nEspero que goste! \u{2728}`,
    CANCELED:   `Olá ${name}! Seu pedido #${id} foi cancelado. Entre em contato para mais informações.`,
  };
  return msgs[status] || `Atualização do pedido #${id}.`;
}

function openWhatsApp(phone: string, message: string) {
  const clean = phone?.replace(/\D/g, '') || '';
  const num = clean.startsWith('55') ? clean : `55${clean}`;
  window.open(`https://wa.me/${num}?text=${encodeURIComponent(message)}`, '_blank');
}

// ─── OrderCard ────────────────────────────────────────────────────────────────
function OrderCard({ order, onStatusChange, onRefresh }: {
  key?: any;
  order: any;
  onStatusChange: (id: string, status: string) => Promise<void>;
  onRefresh: () => void | Promise<void>;
}) {
  const [updating, setUpdating] = useState(false);
  const [showAllStatuses, setShowAllStatuses] = useState(false);

  const status = order.status?.toUpperCase() || 'CREATED';
  const statusCfg = STATUS_MAP[status] || STATUS_PIPELINE[0];
  const fmt = (v: number) => (v || 0).toFixed(2).replace('.', ',');
  const isDelivery = order.delivery_type !== 'pickup';
  const nextMap = isDelivery ? NEXT_STATUS : NEXT_STATUS_PICKUP;
  const nextStep = nextMap[status];
  const otherStatuses = STATUS_PIPELINE.filter(s => s.key !== status && s.key !== nextStep?.key);

  const handleStatus = async (newStatus: string) => {
    // UX-01: Visual confirmation before canceling/rejecting
    if (newStatus === 'CANCELED') {
      const confirm = window.confirm('Tem certeza que deseja CANCELAR este pedido?\n\nO cliente não será notificado automaticamente. Recomenda-se avisá-lo pelo WhatsApp.');
      if (!confirm) return;
    }

    setUpdating(true);
    setShowAllStatuses(false);
    try {
      await onStatusChange(order.id, newStatus);
      onRefresh();
    } finally { setUpdating(false); }
  };

  const timeAgo = () => {
    if (!order.created_at) return '';
    const diff = Date.now() - new Date(order.created_at).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}min atrás`;
    return `${Math.floor(mins / 60)}h atrás`;
  };

  const isFinal = status === 'DELIVERED' || status === 'CANCELED';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`bg-white rounded-2xl border shadow-sm overflow-hidden ${
        status === 'CREATED' ? 'border-blue-300 ring-2 ring-blue-100' : 'border-gray-100'
      }`}
    >
      {/* Header */}
      <div className="p-4 flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="font-black text-gray-800">#{(order.id || '').toString().toUpperCase().slice(-6)}</span>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusCfg.color}`}>
              <span className={`inline-block w-1.5 h-1.5 rounded-full ${statusCfg.dot} mr-1`} />
              {statusCfg.label}
            </span>
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${isDelivery ? 'bg-purple-50 text-purple-600' : 'bg-gray-100 text-gray-500'}`}>
              {isDelivery ? '🛵 Entrega' : '🏪 Retirada'}
            </span>
          </div>

          <p className="font-bold text-gray-800 text-base">{order.customer_name || '—'}</p>

          <div className="flex items-center gap-3 mt-1 text-xs text-gray-400">
            {order.customer_phone && (
              <span className="flex items-center gap-1"><Phone size={11} /> {order.customer_phone}</span>
            )}
            <span>{timeAgo()}</span>
          </div>

          {isDelivery && order.address && (
            <p className="text-xs text-gray-500 mt-1 flex items-start gap-1">
              <MapPin size={11} className="mt-0.5 shrink-0" />
              <span className="truncate">{order.address}</span>
            </p>
          )}
        </div>

        <div className="text-right shrink-0">
          <p className="text-2xl font-black text-pink-600">R$ {fmt(order.amount || (order.amount_cents || 0) / 100)}</p>
          {order.payment_method && (
            <p className="text-xs text-gray-400 mt-0.5">{order.payment_method}</p>
          )}
        </div>
      </div>

      {/* Items */}
      {order.items?.length > 0 && (
        <div className="px-4 pb-3 flex flex-wrap gap-1">
          {order.items.map((item: any, i: number) => (
            <span key={i} className="text-xs bg-pink-50 text-pink-700 px-2 py-0.5 rounded-full font-medium">
              {item.quantity}× {item.name || item.id}
            </span>
          ))}
        </div>
      )}

      {/* Notes */}
      {order.notes && (
        <div className="px-4 pb-3">
          <p className="text-xs bg-yellow-50 border border-yellow-200 text-yellow-700 rounded-lg px-3 py-1.5">
            📝 {order.notes}
          </p>
        </div>
      )}

      {/* ── STATUS ACTION AREA ─────────────────────────────────────── */}
      {!isFinal && (
        <div className="px-4 pb-4 space-y-2">
          {/* NEW ORDER: Confirm / Cancel */}
          {status === 'CREATED' && (
            <div className="flex gap-2">
              <button
                onClick={() => handleStatus('CONFIRMED')}
                disabled={updating}
                className="flex-1 flex items-center justify-center gap-2 py-3 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-black text-sm transition-colors disabled:opacity-50 shadow-sm"
              >
                <CheckCircle size={16} /> Confirmar Pedido
              </button>
              <button
                onClick={() => handleStatus('CANCELED')}
                disabled={updating}
                className="flex items-center justify-center gap-2 px-4 py-3 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl font-bold text-sm transition-colors disabled:opacity-50 border border-red-200"
              >
                <XCircle size={15} /> Recusar
              </button>
            </div>
          )}

          {/* NEXT STEP: Big prominent button */}
          {status !== 'CREATED' && nextStep && (
            <div className="flex gap-2">
              <button
                onClick={() => handleStatus(nextStep.key)}
                disabled={updating}
                className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-black text-sm transition-colors disabled:opacity-50 shadow-sm ${nextStep.color}`}
              >
                {updating
                  ? <RefreshCw size={15} className="animate-spin" />
                  : <span className="text-base">{nextStep.emoji}</span>
                }
                {nextStep.label}
              </button>

              {/* Other status options */}
              <div className="relative">
                <button
                  onClick={() => setShowAllStatuses(v => !v)}
                  className="h-full px-3 border border-gray-200 rounded-xl text-gray-400 hover:bg-gray-50 flex items-center gap-1 text-xs font-bold"
                >
                  <ChevronDown size={14} />
                </button>
                <AnimatePresence>
                  {showAllStatuses && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95, y: -4 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: -4 }}
                      className="absolute right-0 bottom-full mb-1 bg-white border border-gray-200 rounded-xl shadow-lg z-10 min-w-44 overflow-hidden"
                    >
                      <p className="text-xs font-bold text-gray-400 px-3 pt-2 pb-1 uppercase">Mover para</p>
                      {otherStatuses.map(s => (
                        <button
                          key={s.key}
                          onClick={() => handleStatus(s.key)}
                          className="w-full text-left px-3 py-2 text-sm font-bold hover:bg-gray-50 flex items-center gap-2"
                        >
                          <span className={`w-2 h-2 rounded-full ${s.dot}`} />
                          {s.label}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          )}

          {/* WhatsApp button */}
          {order.customer_phone && status !== 'CREATED' && (
            <button
              onClick={() => openWhatsApp(order.customer_phone, buildWhatsAppMessage(order, status))}
              className="w-full flex items-center justify-center gap-2 py-2 bg-green-50 hover:bg-green-100 text-green-700 rounded-xl text-xs font-bold transition-colors border border-green-200"
            >
              <MessageCircle size={13} /> Avisar cliente no WhatsApp
            </button>
          )}
        </div>
      )}

      {/* Final states */}
      {isFinal && (
        <div className="px-4 pb-4 flex items-center justify-between gap-2">
          <span className={`text-xs font-bold flex items-center gap-1 ${status === 'DELIVERED' ? 'text-green-600' : 'text-red-500'}`}>
            {status === 'DELIVERED' ? <><CheckCircle size={13} /> Finalizado</> : <><XCircle size={13} /> Cancelado</>}
          </span>
          {order.customer_phone && status === 'DELIVERED' && (
            <button
              onClick={() => openWhatsApp(order.customer_phone, buildWhatsAppMessage(order, 'DELIVERED'))}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-green-50 text-green-700 border border-green-200 rounded-xl text-xs font-bold hover:bg-green-100"
            >
              <MessageCircle size={12} /> WhatsApp
            </button>
          )}
        </div>
      )}
    </motion.div>
  );
}

// ─── Main ────────────────────────────────────────────────────────────────────
export default function PedidosTab() {
  const [orders, setOrders] = useState<any[]>([]);
  const [filter, setFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ACTIVE');
  const [dateFilter, setDateFilter] = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [newCount, setNewCount] = useState(0);

  const load = async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const data = await api.getOrders(dateFilter ? { date: dateFilter } : {});
      setOrders(data || []);
      setNewCount((data || []).filter((o: any) => o.status === 'CREATED').length);
    } catch (error) {
      alert('Ocorreu um erro ao carregar os pedidos. Verifique a conexão.');
    } finally { if (showSpinner) setLoading(false); }
  };

  useEffect(() => {
    load();
    // UX-05: Pause polling when tab is in background
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') load(false);
    }, 20000);
    return () => clearInterval(t);
  }, [dateFilter]);

  const handleStatusChange = async (id: string, status: string) => {
    try {
      await api.updateOrderStatus(id, status);
    } catch (error) {
      alert('Falha ao atualizar o pedido. Tente novamente.');
      throw error;
    }
  };

  const filtered = orders.filter(o => {
    const search = filter.toLowerCase();
    const matchSearch = !filter ||
      o.customer_name?.toLowerCase().includes(search) ||
      o.id?.toString().includes(search) ||
      o.customer_phone?.includes(search) ||
      o.address?.toLowerCase().includes(search);

    const matchStatus = statusFilter === 'ALL'
      ? true
      : statusFilter === 'ACTIVE'
        ? !['DELIVERED', 'CANCELED'].includes(o.status?.toUpperCase() || '')
        : o.status?.toUpperCase() === statusFilter;

    return matchSearch && matchStatus;
  });

  const todayRevenue = orders
    .filter(o => o.status?.toUpperCase() === 'DELIVERED')
    .reduce((s, o) => s + (o.amount || (o.amount_cents || 0) / 100), 0);
  const activeCount = orders.filter(o => !['DELIVERED', 'CANCELED'].includes(o.status?.toUpperCase() || '')).length;
  const deliveryCount = orders.filter(o => o.delivery_type !== 'pickup' && !['DELIVERED', 'CANCELED'].includes(o.status?.toUpperCase() || '')).length;
  const fmt = (v: number) => v.toFixed(2).replace('.', ',');

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <h2 className="text-2xl font-extrabold text-gray-800 flex items-center gap-2">
          <ShoppingBag className="text-pink-500" /> Pedidos
          {newCount > 0 && (
            <span className="bg-red-500 text-white text-xs font-black px-2 py-0.5 rounded-full animate-pulse flex items-center gap-1">
              <Bell size={11} /> {newCount} novo{newCount > 1 ? 's' : ''}
            </span>
          )}
        </h2>
        <div className="flex items-center gap-2">
          <input type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)}
            className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
          <button onClick={() => load(true)}
            className="flex items-center gap-1.5 bg-pink-50 text-pink-600 px-3 py-2 rounded-xl text-sm font-bold hover:bg-pink-100 transition-colors">
            <RefreshCw size={15} /> Atualizar
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <div className="bg-pink-50 border border-pink-200 rounded-xl p-3">
          <p className="text-xs text-pink-600 font-bold mb-1">💰 Faturado Hoje</p>
          <p className="text-xl font-black text-pink-700">R$ {fmt(todayRevenue)}</p>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
          <p className="text-xs text-blue-600 font-bold mb-1">📋 Pedidos Ativos</p>
          <p className="text-xl font-black text-blue-700">{activeCount}</p>
        </div>
        <div className="bg-purple-50 border border-purple-200 rounded-xl p-3">
          <p className="text-xs text-purple-600 font-bold mb-1">🛵 Entregas</p>
          <p className="text-xl font-black text-purple-700">{deliveryCount}</p>
        </div>
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-3">
          <p className="text-xs text-gray-600 font-bold mb-1">📦 Total no Dia</p>
          <p className="text-xl font-black text-gray-700">{orders.length}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-5 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Filter size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            placeholder="Buscar por nome, telefone, endereço..."
            value={filter} onChange={e => setFilter(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-pink-500 outline-none"
          />
        </div>
        <div className="flex bg-gray-100 rounded-xl p-1 gap-0.5">
          {[
            { key: 'ACTIVE', label: 'Ativos' },
            { key: 'CREATED', label: 'Novos' },
            { key: 'DELIVERING', label: 'Em Rota' },
            { key: 'DELIVERED', label: 'Entregues' },
            { key: 'ALL', label: 'Todos' },
          ].map(f => (
            <button key={f.key} onClick={() => setStatusFilter(f.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                statusFilter === f.key ? 'bg-white shadow text-pink-600' : 'text-gray-500 hover:text-gray-700'
              }`}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* New orders alert */}
      <AnimatePresence>
        {newCount > 0 && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className="bg-blue-50 border border-blue-200 rounded-xl p-3 mb-4 flex items-center gap-3">
            <AlertCircle className="text-blue-500 shrink-0" size={18} />
            <p className="text-sm text-blue-700 font-bold">
              {newCount} novo{newCount > 1 ? 's' : ''} pedido{newCount > 1 ? 's' : ''} aguardando confirmação!
            </p>
            <button onClick={() => setStatusFilter('CREATED')}
              className="ml-auto text-xs bg-blue-500 text-white px-3 py-1.5 rounded-lg font-bold hover:bg-blue-600">
              Ver agora
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin w-8 h-8 border-4 border-pink-500 border-t-transparent rounded-full" />
        </div>
      ) : (
        <div className="space-y-3">
          <AnimatePresence>
            {filtered.map(order => (
              <OrderCard key={order.id} order={order} onStatusChange={handleStatusChange} onRefresh={() => load(false)} />
            ))}
          </AnimatePresence>
          {filtered.length === 0 && (
            <div className="text-center py-16 text-gray-400">
              <ShoppingBag size={48} className="mx-auto mb-4 opacity-30" />
              <p className="font-medium">Nenhum pedido encontrado</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
