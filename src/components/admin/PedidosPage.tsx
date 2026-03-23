/**
 * PedidosPage — unifica Pedidos + Entregas + Produção
 * Os pedidos são carregados UMA VEZ e compartilhados entre as 3 views.
 */
import { useEffect, useState, useMemo, useCallback } from 'react';
import { api } from '../../services/api';
import { motion, AnimatePresence } from 'motion/react';
import {
    ShoppingBag, Truck, FlaskConical,
    Clock, CheckCircle, XCircle, MessageCircle,
    MapPin, Phone, Filter, Bell, ChevronDown,
    RefreshCw, AlertCircle, AlertTriangle,
    Navigation, Map, List, Package,
    Target, TrendingUp, CheckSquare,
} from 'lucide-react';

// ─── Shared types / helpers ───────────────────────────────────────────────────

type View = 'pedidos' | 'entregas' | 'producao';
const fmt = (v: number) => (v || 0).toFixed(2).replace('.', ',');

function openWhatsApp(phone: string, msg: string) {
    const clean = (phone || '').replace(/\D/g, '');
    const num = clean.startsWith('55') ? clean : `55${clean}`;
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, '_blank');
}
function openMaps(address: string) {
    window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`, '_blank');
}
function extractNeighborhood(address: string) {
    if (!address) return 'Sem bairro';
    const parts = address.split(',');
    return parts.length >= 2 ? parts[1]?.trim() : parts[0]?.trim() || 'Outros';
}

function NeighborhoodGroup({ name, orders, onDeliver, onRefresh }: {
    name: string;
    orders: any[];
    onDeliver: (id: string) => Promise<void>;
    onRefresh: () => void;
}) {
    const [open, setOpen] = useState(true);
    const done = orders.filter(o => o.status === 'DELIVERED').length;
    const allDone = done === orders.length;

    return (
        <div className={`rounded-2xl border overflow-hidden shadow-sm ${allDone ? 'border-green-200 bg-green-50' : 'border-gray-200 bg-white'}`}>
            <button onClick={() => setOpen(v => !v)} className="w-full flex items-center justify-between p-4">
                <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${allDone ? 'bg-green-100' : 'bg-purple-100'}`}>
                        <MapPin size={16} className={allDone ? 'text-green-600' : 'text-purple-600'} />
                    </div>
                    <div className="text-left">
                        <p className="font-black text-gray-800">{name}</p>
                        <p className="text-xs text-gray-500">
                            {done}/{orders.length} entregues · R$ {fmt(orders.reduce((s, o) => s + (o.amount || (o.amount_cents || 0) / 100), 0))}
                        </p>
                    </div>
                </div>
                <ChevronDown size={16} className={`text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
                <div className="px-4 pb-4 space-y-3">
                    {orders.map(o => (
                        <DeliveryCard key={o.id} order={o} onDeliver={onDeliver} onRefresh={onRefresh} />
                    ))}
                </div>
            )}
        </div>
    );
}

// ─── Status config ────────────────────────────────────────────────────────────

export const STATUS_PIPELINE = [
    { key: 'CREATED', label: 'Recebido', color: 'bg-blue-100 text-blue-700 border-blue-200', dot: 'bg-blue-400' },
    { key: 'CONFIRMED', label: 'Confirmado', color: 'bg-indigo-100 text-indigo-700 border-indigo-200', dot: 'bg-indigo-400' },
    { key: 'PREPARING', label: 'Em Produção', color: 'bg-orange-100 text-orange-700 border-orange-200', dot: 'bg-orange-400' },
    { key: 'READY', label: 'Pronto', color: 'bg-teal-100 text-teal-700 border-teal-200', dot: 'bg-teal-400' },
    { key: 'DELIVERING', label: 'Saiu p/ Entrega', color: 'bg-purple-100 text-purple-700 border-purple-200', dot: 'bg-purple-400' },
    { key: 'DELIVERED', label: 'Entregue', color: 'bg-green-100 text-green-700 border-green-200', dot: 'bg-green-400' },
    { key: 'CANCELED', label: 'Cancelado', color: 'bg-red-100 text-red-700 border-red-200', dot: 'bg-red-400' },
];
const STATUS_MAP = Object.fromEntries(STATUS_PIPELINE.map(s => [s.key, s]));

const NEXT: Record<string, { key: string; label: string; emoji: string; color: string }> = {
    CONFIRMED: { key: 'PREPARING', label: 'Iniciar Produção', emoji: '🍧', color: 'bg-orange-500 hover:bg-orange-600 text-white' },
    PREPARING: { key: 'READY', label: 'Marcar Pronto', emoji: '✅', color: 'bg-teal-500 hover:bg-teal-600 text-white' },
    READY: { key: 'DELIVERING', label: 'Saiu p/ Entrega', emoji: '🛵', color: 'bg-purple-500 hover:bg-purple-600 text-white' },
    DELIVERING: { key: 'DELIVERED', label: 'Confirmar Entrega', emoji: '🎉', color: 'bg-green-500 hover:bg-green-600 text-white' },
};
const NEXT_PICKUP: typeof NEXT = {
    ...NEXT,
    READY: { key: 'DELIVERED', label: 'Confirmar Retirada', emoji: '🎉', color: 'bg-green-500 hover:bg-green-600 text-white' },
};

function buildWaMsg(order: any, status: string) {
    const name = order.customer_name || 'cliente';
    const id = (order.id || '').toString().toUpperCase().slice(-6);
    const total = (order.amount || (order.amount_cents || 0) / 100).toFixed(2).replace('.', ',');
    const items = (order.items || []).map((i: any) => `${i.quantity}x ${i.name}`).join(', ');
    const msgs: Record<string, string> = {
        CONFIRMED: `Olá ${name}! 🍬 Pedido #${id} confirmado!\n\n🍭 Itens: ${items}\n💰 Total: R$ ${total}`,
        PREPARING: `Olá ${name}! 🍧 Pedido #${id} está sendo preparado!`,
        READY: `Olá ${name}! ✅ Pedido #${id} está PRONTO!\n\n🍭 ${items}\n💰 R$ ${total}`,
        DELIVERING: `Olá ${name}! 🛵 Pedido #${id} saiu para entrega!`,
        DELIVERED: `Olá ${name}! 🎉 Pedido #${id} entregue! Obrigada pela preferência! 🍬`,
        CANCELED: `Olá ${name}! Pedido #${id} cancelado. Entre em contato para mais informações.`,
    };
    return msgs[status] || `Atualização do pedido #${id}.`;
}

// ─── OrderCard ────────────────────────────────────────────────────────────────

function OrderCard({ order, onStatusChange, onRefresh }: {
    order: any;
    onStatusChange: (id: string, status: string) => Promise<void>;
    onRefresh: () => void;
}) {
    const [updating, setUpdating] = useState(false);
    const [showAll, setShowAll] = useState(false);

    const status = (order.status || 'CREATED').toUpperCase();
    const cfg = STATUS_MAP[status] || STATUS_PIPELINE[0];
    const isDelivery = order.delivery_type !== 'pickup';
    const nextMap = isDelivery ? NEXT : NEXT_PICKUP;
    const nextStep = nextMap[status];
    const isFinal = status === 'DELIVERED' || status === 'CANCELED';
    const others = STATUS_PIPELINE.filter(s => s.key !== status && s.key !== nextStep?.key);

    const timeAgo = () => {
        if (!order.created_at) return '';
        const m = Math.floor((Date.now() - new Date(order.created_at).getTime()) / 60000);
        return m < 60 ? `${m}min atrás` : `${Math.floor(m / 60)}h atrás`;
    };

    const handleStatus = async (newStatus: string) => {
        if (newStatus === 'CANCELED' && !window.confirm('Cancelar este pedido?')) return;
        setUpdating(true); setShowAll(false);
        try { await onStatusChange(order.id, newStatus); onRefresh(); }
        finally { setUpdating(false); }
    };

    return (
        <motion.div layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className={`bg-white rounded-2xl border shadow-sm overflow-hidden ${status === 'CREATED' ? 'border-blue-300 ring-2 ring-blue-100' : 'border-gray-100'}`}>
            <div className="p-4 flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="font-black text-gray-800">#{(order.id || '').toString().toUpperCase().slice(-6)}</span>
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${cfg.color}`}>
                            <span className={`inline-block w-1.5 h-1.5 rounded-full ${cfg.dot} mr-1`} />
                            {cfg.label}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${isDelivery ? 'bg-purple-50 text-purple-600' : 'bg-gray-100 text-gray-500'}`}>
                            {isDelivery ? '🛵 Entrega' : '🏪 Retirada'}
                        </span>
                    </div>
                    <p className="font-bold text-gray-800">{order.customer_name || '—'}</p>
                    <div className="flex items-center gap-3 mt-1 text-xs text-gray-400">
                        {order.customer_phone && <span className="flex items-center gap-1"><Phone size={11} /> {order.customer_phone}</span>}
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
                    {order.payment_method && <p className="text-xs text-gray-400 mt-0.5">{order.payment_method}</p>}
                </div>
            </div>

            {order.items?.length > 0 && (
                <div className="px-4 pb-3 flex flex-wrap gap-1">
                    {order.items.map((item: any, i: number) => (
                        <span key={i} className="text-xs bg-pink-50 text-pink-700 px-2 py-0.5 rounded-full font-medium">
                            {item.quantity}× {item.name || item.id}
                        </span>
                    ))}
                </div>
            )}

            {order.notes && (
                <div className="px-4 pb-3">
                    <p className="text-xs bg-yellow-50 border border-yellow-200 text-yellow-700 rounded-lg px-3 py-1.5">📝 {order.notes}</p>
                </div>
            )}

            {!isFinal && (
                <div className="px-4 pb-4 space-y-2">
                    {status === 'CREATED' ? (
                        <div className="flex gap-2">
                            <button onClick={() => handleStatus('CONFIRMED')} disabled={updating}
                                className="flex-1 py-2.5 rounded-xl font-bold text-sm bg-blue-500 hover:bg-blue-600 text-white transition-colors disabled:opacity-50">
                                ✅ Confirmar Pedido
                            </button>
                            <button onClick={() => handleStatus('CANCELED')} disabled={updating}
                                className="px-4 py-2.5 rounded-xl font-bold text-sm bg-red-50 text-red-500 hover:bg-red-100 transition-colors border border-red-200">
                                ✕
                            </button>
                        </div>
                    ) : nextStep ? (
                        <div className="flex gap-2">
                            <button onClick={() => handleStatus(nextStep.key)} disabled={updating}
                                className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition-colors disabled:opacity-50 ${nextStep.color}`}>
                                {updating ? '...' : `${nextStep.emoji} ${nextStep.label}`}
                            </button>
                            {order.customer_phone && (
                                <button onClick={() => openWhatsApp(order.customer_phone, buildWaMsg(order, nextStep.key))}
                                    className="px-3 py-2.5 rounded-xl bg-green-50 text-green-600 hover:bg-green-100 border border-green-200 transition-colors">
                                    <MessageCircle size={16} />
                                </button>
                            )}
                        </div>
                    ) : null}

                    <div className="relative">
                        <button onClick={() => setShowAll(!showAll)}
                            className="w-full flex items-center justify-center gap-1 text-xs text-gray-400 hover:text-gray-600 py-1">
                            Outras opções <ChevronDown size={12} className={`transition-transform ${showAll ? 'rotate-180' : ''}`} />
                        </button>
                        {showAll && (
                            <div className="absolute bottom-full left-0 right-0 bg-white border border-gray-200 rounded-xl shadow-lg p-2 z-10 grid grid-cols-3 gap-1 mb-1">
                                {others.map(s => (
                                    <button key={s.key} onClick={() => handleStatus(s.key)}
                                        className={`text-xs py-1.5 px-2 rounded-lg font-bold border ${s.color} transition-opacity hover:opacity-80`}>
                                        {s.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </motion.div>
    );
}

// ─── DeliveryCard ─────────────────────────────────────────────────────────────

function DeliveryCard({ order, onDeliver, onRefresh }: {
    order: any;
    onDeliver: (id: string) => Promise<void>;
    onRefresh: () => void;
}) {
    const [delivering, setDelivering] = useState(false);
    const isDelivered = order.status === 'DELIVERED';
    const isOnRoute = order.status === 'DELIVERING';

    const handleDeliver = async () => {
        setDelivering(true);
        try { await onDeliver(order.id); onRefresh(); }
        finally { setDelivering(false); }
    };

    return (
        <div className={`bg-white rounded-2xl border p-4 ${isDelivered ? 'border-green-200 bg-green-50 opacity-70' : isOnRoute ? 'border-purple-300 shadow-md' : 'border-gray-100 shadow-sm'}`}>
            <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                        <span className="font-black text-gray-800 text-sm">#{(order.id || '').toString().toUpperCase().slice(-6)}</span>
                        {isDelivered && <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-bold">✅ Entregue</span>}
                        {isOnRoute && <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full font-bold animate-pulse">🛵 Em Rota</span>}
                    </div>
                    <p className="font-bold text-gray-800">{order.customer_name}</p>
                    <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1"><Phone size={11} /> {order.customer_phone || '—'}</p>
                    <button onClick={() => order.address && openMaps(order.address)}
                        className="flex items-start gap-1 text-xs text-blue-600 hover:text-blue-800 mt-1.5 text-left">
                        <MapPin size={11} className="mt-0.5 shrink-0" />
                        <span className="underline">{order.address || 'Endereço não informado'}</span>
                    </button>
                    {order.items?.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                            {order.items.map((item: any, i: number) => (
                                <span key={i} className="text-xs bg-pink-50 text-pink-700 px-2 py-0.5 rounded-full">{item.quantity}× {item.name || item.id}</span>
                            ))}
                        </div>
                    )}
                </div>
                <div className="text-right shrink-0">
                    <p className="text-lg font-black text-pink-600">R$ {fmt(order.amount || (order.amount_cents || 0) / 100)}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{order.payment_method || 'PIX'}</p>
                </div>
            </div>

            {order.notes && <p className="text-xs bg-yellow-50 border border-yellow-200 text-yellow-700 rounded-lg px-3 py-1.5 mt-3">📝 {order.notes}</p>}

            {!isDelivered && (
                <div className="flex items-center gap-2 mt-3 flex-wrap">
                    {order.customer_phone && (
                        <button onClick={() => openWhatsApp(order.customer_phone, `Olá ${order.customer_name}! 🛵 Seu pedido está a caminho!`)}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-green-500 hover:bg-green-600 text-white rounded-xl text-xs font-bold">
                            <MessageCircle size={13} /> Avisar Saída
                        </button>
                    )}
                    <button onClick={() => order.address && openMaps(order.address)}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-xl text-xs font-bold border border-blue-200">
                        <Navigation size={13} /> Ver Rota
                    </button>
                    <button onClick={handleDeliver} disabled={delivering}
                        className="ml-auto flex items-center gap-1.5 px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-xl text-xs font-bold disabled:opacity-50">
                        {delivering ? <RefreshCw size={13} className="animate-spin" /> : <CheckCircle size={13} />}
                        Marcar Entregue
                    </button>
                </div>
            )}
        </div>
    );
}

// ─── ProductionRow ────────────────────────────────────────────────────────────

interface ProductionItem {
    productId: string; productName: string;
    orderedQty: number; productionQty: number;
    availableQty: number; unit: string;
}

function ProductionRow({ item, onChange }: { item: ProductionItem; onChange: (id: string, qty: number) => void }) {
    const surplus = item.productionQty - item.orderedQty;
    const isShort = item.productionQty < item.orderedQty;
    const isExact = item.productionQty === item.orderedQty;

    return (
        <div className={`bg-white rounded-2xl border p-4 shadow-sm ${isShort ? 'border-red-200 bg-red-50' : isExact ? 'border-teal-200' : 'border-gray-100'}`}>
            <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <p className="font-bold text-gray-800">{item.productName}</p>
                        {isShort && <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-bold flex items-center gap-1"><AlertTriangle size={11} /> Insuficiente</span>}
                        {isExact && <span className="text-xs bg-teal-100 text-teal-700 px-2 py-0.5 rounded-full font-bold">✅ Exato</span>}
                        {surplus > 0 && <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-bold">+{surplus} sobra</span>}
                    </div>
                    <div className="flex items-center gap-4 text-xs text-gray-500">
                        <span className="flex items-center gap-1"><ShoppingBag size={11} /><strong className="text-gray-700">{item.orderedQty}</strong> pedidos</span>
                        {item.availableQty > 0 && <span className="flex items-center gap-1"><Package size={11} /><strong className="text-gray-700">{item.availableQty}</strong> estoque</span>}
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <div className="text-right mr-2">
                        <p className="text-xs text-gray-500">Produzir</p>
                        <p className={`text-2xl font-black ${isShort ? 'text-red-600' : 'text-gray-800'}`}>{item.productionQty}</p>
                        <p className="text-xs text-gray-400">{item.unit}</p>
                    </div>
                    <div className="flex flex-col gap-1">
                        <button onClick={() => onChange(item.productId, item.productionQty + 1)}
                            className="w-9 h-9 rounded-xl bg-pink-100 hover:bg-pink-200 text-pink-700 font-black flex items-center justify-center">+</button>
                        <button onClick={() => onChange(item.productId, Math.max(0, item.productionQty - 1))}
                            className="w-9 h-9 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-600 font-black flex items-center justify-center">−</button>
                    </div>
                </div>
            </div>
            <div className="mt-3">
                <div className="flex justify-between text-xs text-gray-400 mb-1">
                    <span>Cobertura</span>
                    <span>{Math.min(100, Math.round((item.productionQty / Math.max(1, item.orderedQty)) * 100))}%</span>
                </div>
                <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${isShort ? 'bg-red-400' : 'bg-teal-400'}`}
                        style={{ width: `${Math.min(100, (item.productionQty / Math.max(1, item.orderedQty)) * 100)}%` }} />
                </div>
            </div>
        </div>
    );
}

// ─── View: Pedidos ────────────────────────────────────────────────────────────

function ViewPedidos({ orders, loading, onStatusChange, onRefresh }: {
    orders: any[]; loading: boolean;
    onStatusChange: (id: string, status: string) => Promise<void>;
    onRefresh: () => void;
}) {
    const [filter, setFilter] = useState('');
    const [statusFilter, setStatus] = useState('ACTIVE');

    const newCount = orders.filter(o => o.status === 'CREATED').length;
    const todayRev = orders.filter(o => o.status === 'DELIVERED')
        .reduce((s, o) => s + (o.amount || (o.amount_cents || 0) / 100), 0);
    const active = orders.filter(o => !['DELIVERED', 'CANCELED'].includes(o.status || '')).length;
    const delivering = orders.filter(o => o.delivery_type !== 'pickup' && !['DELIVERED', 'CANCELED'].includes(o.status || '')).length;

    const filtered = orders.filter(o => {
        const q = filter.toLowerCase();
        const matchQ = !q || o.customer_name?.toLowerCase().includes(q) || o.id?.toString().includes(q) || o.customer_phone?.includes(q);
        const matchS = statusFilter === 'ALL' ? true
            : statusFilter === 'ACTIVE' ? !['DELIVERED', 'CANCELED'].includes((o.status || '').toUpperCase())
                : (o.status || '').toUpperCase() === statusFilter;
        return matchQ && matchS;
    });

    return (
        <div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
                {[
                    { label: '💰 Faturado', value: `R$ ${fmt(todayRev)}`, color: 'text-pink-700', bg: 'bg-pink-50 border-pink-200' },
                    { label: '📋 Ativos', value: String(active), color: 'text-blue-700', bg: 'bg-blue-50 border-blue-200' },
                    { label: '🛵 Entregas', value: String(delivering), color: 'text-purple-700', bg: 'bg-purple-50 border-purple-200' },
                    { label: '📦 Total', value: String(orders.length), color: 'text-gray-700', bg: 'bg-gray-50 border-gray-200' },
                ].map((k, i) => (
                    <div key={i} className={`${k.bg} border rounded-xl p-3`}>
                        <p className="text-xs font-bold text-gray-500 mb-1">{k.label}</p>
                        <p className={`text-xl font-black ${k.color}`}>{k.value}</p>
                    </div>
                ))}
            </div>

            <div className="flex gap-2 mb-4 flex-wrap">
                <div className="relative flex-1 min-w-48">
                    <Filter size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input placeholder="Buscar..." value={filter} onChange={e => setFilter(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                </div>
                <div className="flex bg-gray-100 rounded-xl p-1 gap-0.5">
                    {[['ACTIVE', 'Ativos'], ['CREATED', 'Novos'], ['DELIVERING', 'Em Rota'], ['DELIVERED', 'Entregues'], ['ALL', 'Todos']].map(([k, l]) => (
                        <button key={k} onClick={() => setStatus(k)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${statusFilter === k ? 'bg-white shadow text-pink-600' : 'text-gray-500 hover:text-gray-700'}`}>
                            {l}
                        </button>
                    ))}
                </div>
            </div>

            <AnimatePresence>
                {newCount > 0 && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                        className="bg-blue-50 border border-blue-200 rounded-xl p-3 mb-4 flex items-center gap-3">
                        <AlertCircle className="text-blue-500 shrink-0" size={18} />
                        <p className="text-sm text-blue-700 font-bold">{newCount} novo{newCount > 1 ? 's' : ''} pedido{newCount > 1 ? 's' : ''} aguardando!</p>
                        <button onClick={() => setStatus('CREATED')} className="ml-auto text-xs bg-blue-500 text-white px-3 py-1.5 rounded-lg font-bold hover:bg-blue-600">Ver agora</button>
                    </motion.div>
                )}
            </AnimatePresence>

            {loading ? (
                <div className="flex justify-center py-16"><div className="animate-spin w-8 h-8 border-4 border-pink-500 border-t-transparent rounded-full" /></div>
            ) : (
                <div className="space-y-3">
                    <AnimatePresence>
                        {filtered.map(order => (
                            <OrderCard key={order.id} order={order} onStatusChange={onStatusChange} onRefresh={onRefresh} />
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

// ─── View: Entregas ───────────────────────────────────────────────────────────

function ViewEntregas({ orders, loading, onDeliver, onRefresh }: {
    orders: any[]; loading: boolean;
    onDeliver: (id: string) => Promise<void>;
    onRefresh: () => void;
}) {
    const [view, setView] = useState<'bairro' | 'lista'>('bairro');

    const deliveryOrders = orders.filter(o => o.delivery_type !== 'pickup' && o.status !== 'CANCELED');
    const pickupOrders = orders.filter(o => o.delivery_type === 'pickup' && o.status !== 'CANCELED');
    const pending = deliveryOrders.filter(o => o.status !== 'DELIVERED');
    const delivered = deliveryOrders.filter(o => o.status === 'DELIVERED');
    const totalRoute = pending.reduce((s, o) => s + (o.amount || (o.amount_cents || 0) / 100), 0);

    const byNeighborhood = deliveryOrders.reduce((acc: Record<string, any[]>, o) => {
        const n = extractNeighborhood(o.address || '');
        acc[n] = acc[n] || [];
        acc[n].push(o);
        return acc;
    }, {});

    const openAllAddresses = () => {
        if (!pending.length) return;
        const q = pending.map(o => encodeURIComponent(o.address || '')).join('/');
        window.open(`https://www.google.com/maps/dir/${q}`, '_blank');
    };

    const printList = () => {
        const lines = pending.map((o, i) =>
            `${i + 1}. ${o.customer_name} — ${o.address}\n   Tel: ${o.customer_phone || '—'} | R$ ${fmt(o.amount || 0)} | ${o.payment_method || 'PIX'}`
        ).join('\n\n');
        const w = window.open('', '_blank');
        if (w) {
            w.document.write(`<html><body style="font-family:sans-serif;padding:20px"><h2>📦 Entregas — ${new Date().toLocaleDateString('pt-BR')}</h2><p>${pending.length} entregas · R$ ${fmt(totalRoute)}</p><hr/><pre style="line-height:1.8">${lines}</pre></body></html>`);
            w.print();
        }
    };

    return (
        <div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
                {[
                    { label: '🛵 Pendentes', value: String(pending.length), color: 'text-purple-700', bg: 'bg-purple-50 border-purple-200' },
                    { label: '✅ Entregues', value: String(delivered.length), color: 'text-green-700', bg: 'bg-green-50 border-green-200' },
                    { label: '🏪 Retiradas', value: String(pickupOrders.length), color: 'text-blue-700', bg: 'bg-blue-50 border-blue-200' },
                    { label: '💰 A Receber', value: `R$ ${fmt(totalRoute)}`, color: 'text-pink-700', bg: 'bg-pink-50 border-pink-200' },
                ].map((k, i) => (
                    <div key={i} className={`${k.bg} border rounded-xl p-3`}>
                        <p className="text-xs font-bold text-gray-500 mb-1">{k.label}</p>
                        <p className={`text-xl font-black ${k.color}`}>{k.value}</p>
                    </div>
                ))}
            </div>

            {pending.length > 0 && (
                <div className="flex gap-2 mb-4 flex-wrap">
                    <button onClick={openAllAddresses} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold">
                        <Map size={15} /> Rota no Maps
                    </button>
                    <button onClick={printList} className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-sm font-bold">
                        <List size={15} /> Imprimir Lista
                    </button>
                </div>
            )}

            <div className="flex bg-gray-100 rounded-xl p-1 gap-1 w-fit mb-4">
                {[['bairro', '🗺 Por Bairro'], ['lista', '📋 Lista']].map(([k, l]) => (
                    <button key={k} onClick={() => setView(k as any)}
                        className={`px-3 py-1.5 rounded-lg text-sm font-bold transition-all ${view === k ? 'bg-white shadow text-pink-600' : 'text-gray-500'}`}>{l}</button>
                ))}
            </div>

            {loading ? (
                <div className="flex justify-center py-16"><div className="animate-spin w-8 h-8 border-4 border-pink-500 border-t-transparent rounded-full" /></div>
            ) : (
                <>
                    {view === 'bairro' && (
                        <div className="space-y-4">
                            {Object.entries(byNeighborhood).length === 0 && (
                                <div className="text-center py-16 text-gray-400">
                                    <Truck size={48} className="mx-auto mb-4 opacity-30" />
                                    <p>Nenhuma entrega</p>
                                </div>
                            )}
                            {Object.entries(byNeighborhood)
                                .sort(([, a], [, b]) =>
                                    (b as any[]).filter(o => o.status !== 'DELIVERED').length -
                                    (a as any[]).filter(o => o.status !== 'DELIVERED').length
                                )
                                .map(([n, nos]) => (
                                    <NeighborhoodGroup
                                        key={n}
                                        name={n}
                                        orders={nos as any[]}
                                        onDeliver={onDeliver}
                                        onRefresh={onRefresh}
                                    />
                                ))}
                        </div>
                    )}
                    {view === 'lista' && (
                        <div className="space-y-3">
                            {deliveryOrders.map(o => <DeliveryCard key={o.id} order={o} onDeliver={onDeliver} onRefresh={onRefresh} />)}
                            {deliveryOrders.length === 0 && <div className="text-center py-16 text-gray-400"><Truck size={48} className="mx-auto mb-4 opacity-30" /><p>Nenhuma entrega</p></div>}
                        </div>
                    )}
                    {pickupOrders.length > 0 && (
                        <div className="mt-8">
                            <h3 className="font-bold text-gray-700 mb-3 flex items-center gap-2"><Package size={16} /> Retiradas ({pickupOrders.length})</h3>
                            <div className="space-y-2">
                                {pickupOrders.map(o => (
                                    <div key={o.id} className={`bg-white border rounded-xl p-4 flex items-center justify-between gap-3 ${o.status === 'DELIVERED' ? 'border-green-200 bg-green-50 opacity-70' : 'border-gray-100'}`}>
                                        <div>
                                            <p className="font-bold text-gray-800">{o.customer_name}</p>
                                            <p className="text-xs text-gray-500">{o.customer_phone}</p>
                                            <div className="flex flex-wrap gap-1 mt-1">
                                                {o.items?.map((item: any, i: number) => <span key={i} className="text-xs bg-pink-50 text-pink-700 px-2 py-0.5 rounded-full">{item.quantity}× {item.name || item.id}</span>)}
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className="font-black text-pink-600">R$ {fmt(o.amount || 0)}</p>
                                            {o.status !== 'DELIVERED'
                                                ? <button onClick={async () => { await api.updateOrderStatus(o.id, 'DELIVERED'); onRefresh(); }} className="mt-2 text-xs bg-green-500 text-white px-3 py-1.5 rounded-lg font-bold hover:bg-green-600">✅ Retirado</button>
                                                : <span className="text-xs text-green-600 font-bold">✅ Retirado</span>}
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

// ─── View: Produção ───────────────────────────────────────────────────────────

function ViewProducao({ orders, loading, onRefresh }: {
    orders: any[]; loading: boolean; onRefresh: () => void;
}) {
    const [catalog, setCatalog] = useState<any[]>([]);
    const [stock, setStock] = useState<any[]>([]);
    const [prodQtys, setProdQtys] = useState<Record<string, number>>({});
    const [saved, setSaved] = useState(false);
    const [loadingExtra, setLoadingExtra] = useState(true);

    useEffect(() => {
        const loadExtra = async () => {
            setLoadingExtra(true);
            try {
                const [c, s] = await Promise.all([api.getCatalog(), api.getStock()]);
                setCatalog(c || []);
                setStock(s || []);
            } finally { setLoadingExtra(false); }
        };
        loadExtra();
    }, []);

    const demandMap = useMemo(() => {
        const map: Record<string, { name: string; qty: number }> = {};
        orders.filter(o => !['CANCELED', 'DELIVERED'].includes((o.status || '').toUpperCase()))
            .forEach(order => (order.items || []).forEach((item: any) => {
                const key = item.name || item.id;
                map[key] = map[key] || { name: key, qty: 0 };
                map[key].qty += item.quantity || 1;
            }));
        return map;
    }, [orders]);

    const productionItems: ProductionItem[] = useMemo(() => {
        const items: ProductionItem[] = [];
        const seen = new Set<string>();
        Object.entries(demandMap).forEach(([key, d]) => {
            if (seen.has(key)) return; seen.add(key);
            const si = stock.find(s => s.name?.toLowerCase() === key.toLowerCase());
            items.push({ productId: key, productName: (d as any).name, orderedQty: (d as any).qty, productionQty: prodQtys[key] ?? (d as any).qty, availableQty: si ? parseFloat(si.quantity) : 0, unit: si?.unit || 'un' });
        });
        catalog.forEach(cat => (cat.items || []).forEach((prod: any) => {
            if (seen.has(prod.name || prod.id)) return; seen.add(prod.name || prod.id);
            items.push({ productId: prod.name || prod.id, productName: prod.name || prod.id, orderedQty: 0, productionQty: prodQtys[prod.name || prod.id] ?? 0, availableQty: 0, unit: 'un' });
        }));
        return items;
    }, [demandMap, catalog, stock, prodQtys]);

    const handleChange = (id: string, qty: number) => setProdQtys(p => ({ ...p, [id]: qty }));

    const autoFill = () => {
        const filled: Record<string, number> = {};
        productionItems.forEach(i => { filled[i.productId] = i.orderedQty; });
        setProdQtys(filled);
    };

    const savePlan = async () => {
        await api.saveProductionPlan({ items: productionItems.filter(i => (prodQtys[i.productId] ?? i.productionQty) > 0).map(i => ({ name: i.productName, quantity: prodQtys[i.productId] ?? i.productionQty })) });
        for (const item of productionItems) {
            const qty = prodQtys[item.productId] ?? item.orderedQty;
            if (qty > 0) {
                const existing = stock.find(s => s.name?.toLowerCase() === item.productName.toLowerCase());
                await api.saveStockItem({ ...(existing ? { id: existing.id, cost_price: String((existing.cost_price || 0) / 100), category: existing.category || 'Produção' } : { cost_price: '0', category: 'Produção' }), name: item.productName, quantity: String(qty), min_quantity: String(Math.max(1, item.orderedQty)), unit: item.unit || 'un' });
            }
        }
        setSaved(true); setTimeout(() => setSaved(false), 3000);
        onRefresh();
    };

    const withDemand = productionItems.filter(i => i.orderedQty > 0).sort((a, b) => b.orderedQty - a.orderedQty);
    const noDemand = productionItems.filter(i => i.orderedQty === 0);
    const itemsShort = productionItems.filter(i => i.productionQty < i.orderedQty && i.orderedQty > 0);
    const totalProd = productionItems.reduce((s, i) => s + i.productionQty, 0);

    return (
        <div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
                {[
                    { label: '📦 Pedidos Ativos', value: String(orders.filter(o => !['CANCELED', 'DELIVERED'].includes((o.status || '').toUpperCase())).length), color: 'text-pink-700', bg: 'bg-pink-50 border-pink-200' },
                    { label: '🍭 Total Pedido', value: `${productionItems.reduce((s, i) => s + i.orderedQty, 0)} un`, color: 'text-orange-700', bg: 'bg-orange-50 border-orange-200' },
                    { label: '🏭 Plano de Prod.', value: `${totalProd} un`, color: 'text-teal-700', bg: 'bg-teal-50 border-teal-200' },
                    { label: itemsShort.length > 0 ? '⚠️ Atenção' : '✅ Status', value: itemsShort.length > 0 ? `${itemsShort.length} curtos` : 'OK', color: itemsShort.length > 0 ? 'text-red-700' : 'text-green-700', bg: itemsShort.length > 0 ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200' },
                ].map((k, i) => <div key={i} className={`${k.bg} border rounded-xl p-3`}><p className="text-xs font-bold text-gray-500 mb-1">{k.label}</p><p className={`text-xl font-black ${k.color}`}>{k.value}</p></div>)}
            </div>

            {itemsShort.length > 0 && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-4 flex items-start gap-3">
                    <AlertTriangle className="text-red-500 shrink-0" size={18} />
                    <div><p className="font-bold text-red-700">Produção insuficiente para cobrir pedidos!</p><p className="text-sm text-red-600 mt-1">{itemsShort.map(i => `${i.productName} (${i.orderedQty} pedidos, ${i.productionQty} planejados)`).join(' · ')}</p></div>
                </div>
            )}

            <div className="flex gap-2 mb-5">
                <button onClick={autoFill} className="flex items-center gap-2 px-4 py-2 bg-teal-500 hover:bg-teal-600 text-white rounded-xl text-sm font-bold"><Target size={15} /> Preencher Demanda</button>
                <button onClick={savePlan} className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold ${saved ? 'bg-green-100 text-green-700 border border-green-300' : 'bg-pink-500 hover:bg-pink-600 text-white'}`}>
                    {saved ? '✅ Salvo!' : '💾 Salvar Plano'}
                </button>
            </div>

            {loading || loadingExtra ? (
                <div className="flex justify-center py-16"><div className="animate-spin w-8 h-8 border-4 border-pink-500 border-t-transparent rounded-full" /></div>
            ) : (
                <div className="space-y-3">
                    {withDemand.length > 0 && <>
                        <h3 className="text-xs font-bold uppercase text-gray-400">🔴 Com pedidos em aberto</h3>
                        {withDemand.map(i => <ProductionRow key={i.productId} item={i} onChange={handleChange} />)}
                    </>}
                    {noDemand.length > 0 && <>
                        <h3 className="text-xs font-bold uppercase text-gray-400 mt-4">📋 Outros produtos</h3>
                        {noDemand.map(i => <ProductionRow key={i.productId} item={i} onChange={handleChange} />)}
                    </>}
                    {productionItems.length === 0 && <div className="text-center py-16 text-gray-400"><FlaskConical size={48} className="mx-auto mb-4 opacity-30" /><p>Nenhum produto no catálogo</p></div>}
                    {productionItems.filter(i => i.productionQty > 0).length > 0 && (
                        <div className="mt-4 bg-gradient-to-r from-pink-500 to-rose-400 rounded-2xl p-5 text-white">
                            <h3 className="font-black text-lg mb-3">📋 Resumo da Produção</h3>
                            {productionItems.filter(i => i.productionQty > 0).map(i => (
                                <div key={i.productId} className="flex justify-between text-sm mb-1">
                                    <span className="opacity-90">{i.productName}</span>
                                    <span className="font-black">{i.productionQty} un</span>
                                </div>
                            ))}
                            <div className="border-t border-white/30 pt-2 mt-2 flex justify-between font-black">
                                <span>TOTAL</span><span>{totalProd} unidades</span>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

// ─── Sub-tab bar ──────────────────────────────────────────────────────────────

const VIEWS: { id: View; label: string; icon: React.ElementType }[] = [
    { id: 'pedidos', label: 'Pedidos', icon: ShoppingBag },
    { id: 'entregas', label: 'Entregas', icon: Truck },
    { id: 'producao', label: 'Produção', icon: FlaskConical },
];

// ─── Main export ──────────────────────────────────────────────────────────────

export default function PedidosPage({ initialView = 'pedidos' }: { initialView?: View }) {
    const [view, setView] = useState<View>(initialView);
    const [orders, setOrders] = useState<any[]>([]);
    const [dateFilter, setDate] = useState(new Date().toISOString().slice(0, 10));
    const [loading, setLoading] = useState(true);

    const load = useCallback(async (spinner = true) => {
        if (spinner) setLoading(true);
        try {
            const data = await api.getOrders(dateFilter ? { date: dateFilter } : {});
            setOrders(data || []);
        } catch { alert('Erro ao carregar pedidos.'); }
        finally { if (spinner) setLoading(false); }
    }, [dateFilter]);

    useEffect(() => {
        load();
        const t = setInterval(() => { if (document.visibilityState === 'visible') load(false); }, 20000);
        return () => clearInterval(t);
    }, [load]);

    const handleStatusChange = async (id: string, status: string) => {
        await api.updateOrderStatus(id, status);
    };
    const handleDeliver = async (id: string) => {
        await api.updateOrderStatus(id, 'DELIVERED');
    };

    const newCount = orders.filter(o => o.status === 'CREATED').length;

    return (
        <div>
            {/* Header */}
            <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
                <h2 className="text-2xl font-extrabold text-gray-800 flex items-center gap-2">
                    <ShoppingBag className="text-pink-500" />
                    {VIEWS.find(v => v.id === view)?.label}
                    {newCount > 0 && (
                        <span className="bg-red-500 text-white text-xs font-black px-2 py-0.5 rounded-full animate-pulse flex items-center gap-1">
                            <Bell size={11} /> {newCount}
                        </span>
                    )}
                </h2>
                <div className="flex items-center gap-2">
                    <input type="date" value={dateFilter} onChange={e => setDate(e.target.value)}
                        className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                    <button onClick={() => load(true)}
                        className="flex items-center gap-1.5 bg-pink-50 text-pink-600 px-3 py-2 rounded-xl text-sm font-bold hover:bg-pink-100">
                        <RefreshCw size={15} /> Atualizar
                    </button>
                </div>
            </div>

            {/* View tabs */}
            <div className="flex bg-gray-100 rounded-2xl p-1 gap-1 mb-5 w-fit">
                {VIEWS.map(v => {
                    const Icon = v.icon;
                    return (
                        <button key={v.id} onClick={() => setView(v.id)}
                            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${view === v.id ? 'bg-white shadow text-pink-600' : 'text-gray-500 hover:text-gray-700'}`}>
                            <Icon size={14} /> {v.label}
                        </button>
                    );
                })}
            </div>

            {/* Content — todas as views ficam montadas, só a ativa é visível.
                Isso preserva o estado local (prodQtys, filtros, etc.) ao trocar de aba. */}
            <div className={view === 'pedidos' ? 'block' : 'hidden'}>
                <ViewPedidos orders={orders} loading={loading} onStatusChange={handleStatusChange} onRefresh={() => load(false)} />
            </div>
            <div className={view === 'entregas' ? 'block' : 'hidden'}>
                <ViewEntregas orders={orders} loading={loading} onDeliver={handleDeliver} onRefresh={() => load(false)} />
            </div>
            <div className={view === 'producao' ? 'block' : 'hidden'}>
                <ViewProducao orders={orders} loading={loading} onRefresh={() => load(false)} />
            </div>
        </div>
    );
}