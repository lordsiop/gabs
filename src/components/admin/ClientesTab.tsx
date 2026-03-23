/**
 * ClientesTab — CRM mobile-first completo
 * Agrega clientes a partir de pedidos + registros salvos.
 * Features: lista segmentada, perfil detalhado, histórico,
 *           fidelidade, notas, filtros e métricas.
 */
import { useEffect, useState, useMemo, useCallback } from 'react';
import { api } from '../../services/api';
import { motion, AnimatePresence } from 'motion/react';
import {
  Users, Phone, MapPin, ShoppingBag, Star, MessageCircle,
  Search, ChevronRight, X, RefreshCw, TrendingUp,
  Clock, CheckCircle, Gift, StickyNote, Tag,
  ArrowLeft, Package, Wallet, Calendar,
  Crown, Flame, Sparkles, UserCheck, AlertCircle,
  ChevronDown, ChevronUp,
} from 'lucide-react';

// ─── Tipos ─────────────────────────────────────────────────────────────────────

interface ClientRecord {
  id: string;             // phone normalizado como chave
  name: string;
  phone: string;
  address: string;
  orders: OrderSummary[];
  notes: string;
  tag: ClientTag;
  firstSeen: string;
  lastSeen: string;
}

interface OrderSummary {
  id: string;
  status: string;
  amount: number;
  items: { name: string; quantity: number }[];
  delivery_type: string;
  created_at: string;
  payment_method: string;
}

type ClientTag = 'vip' | 'regular' | 'novo' | 'inativo' | 'none';
type Segment = 'todos' | 'vip' | 'regular' | 'novo' | 'inativo';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (v: number) => (v || 0).toFixed(2).replace('.', ',');

function normalizePhone(p: string) {
  return (p || '').replace(/\D/g, '');
}

function openWhatsApp(phone: string, msg: string) {
  const clean = normalizePhone(phone);
  const num = clean.startsWith('55') ? clean : `55${clean}`;
  window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, '_blank');
}

function timeAgo(dateStr: string) {
  if (!dateStr) return '';
  const d = Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000);
  if (d === 0) return 'Hoje';
  if (d === 1) return 'Ontem';
  if (d < 7) return `${d} dias atrás`;
  if (d < 30) return `${Math.floor(d / 7)} sem. atrás`;
  if (d < 365) return `${Math.floor(d / 30)} meses atrás`;
  return `${Math.floor(d / 365)} ano(s) atrás`;
}

function autoTag(client: ClientRecord): ClientTag {
  if (client.tag !== 'none') return client.tag;
  const total = client.orders.filter(o => o.status === 'DELIVERED').reduce((s, o) => s + o.amount, 0);
  const count = client.orders.filter(o => o.status === 'DELIVERED').length;
  const daysSince = client.lastSeen
    ? Math.floor((Date.now() - new Date(client.lastSeen).getTime()) / 86400000)
    : 999;
  if (daysSince > 60) return 'inativo';
  if (total >= 200 || count >= 8) return 'vip';
  if (count >= 3) return 'regular';
  return 'novo';
}

const TAG_CFG: Record<string, { label: string; color: string; bg: string; icon: React.ElementType }> = {
  vip: { label: 'VIP', color: 'text-yellow-700', bg: 'bg-yellow-100 border-yellow-300', icon: Crown },
  regular: { label: 'Regular', color: 'text-blue-700', bg: 'bg-blue-100 border-blue-300', icon: UserCheck },
  novo: { label: 'Novo', color: 'text-green-700', bg: 'bg-green-100 border-green-300', icon: Sparkles },
  inativo: { label: 'Inativo', color: 'text-gray-500', bg: 'bg-gray-100 border-gray-300', icon: Clock },
  none: { label: 'Sem tag', color: 'text-gray-500', bg: 'bg-gray-100 border-gray-200', icon: Tag },
};

const STATUS_CFG: Record<string, { label: string; color: string }> = {
  CREATED: { label: 'Recebido', color: 'text-blue-600 bg-blue-50' },
  CONFIRMED: { label: 'Confirmado', color: 'text-indigo-600 bg-indigo-50' },
  PREPARING: { label: 'Em Produção', color: 'text-orange-600 bg-orange-50' },
  READY: { label: 'Pronto', color: 'text-teal-600 bg-teal-50' },
  DELIVERING: { label: 'Em Entrega', color: 'text-purple-600 bg-purple-50' },
  DELIVERED: { label: 'Entregue', color: 'text-green-600 bg-green-50' },
  CANCELED: { label: 'Cancelado', color: 'text-red-500 bg-red-50' },
};

// ─── Avatar ────────────────────────────────────────────────────────────────────

function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const initials = (name || '?').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const colors = [
    'from-pink-400 to-rose-400',
    'from-purple-400 to-violet-400',
    'from-blue-400 to-indigo-400',
    'from-teal-400 to-cyan-400',
    'from-orange-400 to-amber-400',
    'from-green-400 to-emerald-400',
  ];
  const colorIdx = (name || '').charCodeAt(0) % colors.length;
  const sizeClass = size === 'sm' ? 'w-9 h-9 text-sm' : size === 'lg' ? 'w-16 h-16 text-xl' : 'w-11 h-11 text-base';
  return (
    <div className={`${sizeClass} rounded-2xl bg-gradient-to-br ${colors[colorIdx]} flex items-center justify-center font-black text-white shrink-0 shadow-sm`}>
      {initials}
    </div>
  );
}

// ─── Loyalty Bar ───────────────────────────────────────────────────────────────

function LoyaltyBar({ count, goal }: { count: number; goal: number }) {
  const pct = Math.min(100, Math.round((count / Math.max(1, goal)) * 100));
  const completed = Math.floor(count / goal);
  const remaining = goal - (count % goal);
  const current = count % goal;

  return (
    <div className="bg-gradient-to-br from-pink-50 to-rose-50 border border-pink-200 rounded-2xl p-4">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Gift size={16} className="text-pink-500" />
          <span className="font-bold text-gray-800 text-sm">Fidelidade</span>
        </div>
        {completed > 0 && (
          <span className="text-xs bg-pink-500 text-white px-2 py-0.5 rounded-full font-bold">
            🎁 {completed}× prêmio{completed > 1 ? 's' : ''}!
          </span>
        )}
      </div>
      <div className="flex items-center gap-3 mb-2">
        {Array.from({ length: goal }).map((_, i) => (
          <div key={i} className={`flex-1 h-2.5 rounded-full transition-all ${i < current ? 'bg-pink-500' : 'bg-pink-100'}`} />
        ))}
      </div>
      <p className="text-xs text-gray-500">
        {current}/{goal} pedidos •{' '}
        {remaining === 0
          ? '🎉 Prêmio liberado!'
          : `falta${remaining > 1 ? 'm' : ''} ${remaining} para o próximo prêmio`}
      </p>
    </div>
  );
}

// ─── Order History Item ────────────────────────────────────────────────────────

function OrderHistoryItem({ order }: { order: OrderSummary }) {
  const [open, setOpen] = useState(false);
  const cfg = STATUS_CFG[order.status?.toUpperCase()] || { label: order.status, color: 'text-gray-500 bg-gray-50' };
  const isDelivered = order.status === 'DELIVERED';

  return (
    <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
      <button onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between p-3.5 text-left">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${isDelivered ? 'bg-green-100' : 'bg-gray-100'}`}>
            {isDelivered ? <CheckCircle size={15} className="text-green-600" /> : <Package size={15} className="text-gray-500" />}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-black text-gray-600">#{(order.id || '').toString().toUpperCase().slice(-6)}</p>
            <p className="text-xs text-gray-400 truncate">{timeAgo(order.created_at)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${cfg.color}`}>{cfg.label}</span>
          <span className="font-black text-pink-600 text-sm">R$ {fmt(order.amount)}</span>
          {open ? <ChevronUp size={14} className="text-gray-400" /> : <ChevronDown size={14} className="text-gray-400" />}
        </div>
      </button>
      {open && (
        <div className="px-3.5 pb-3.5 border-t border-gray-50">
          <div className="pt-3 space-y-1.5">
            {order.items?.map((item, i) => (
              <div key={i} className="flex justify-between text-xs">
                <span className="text-gray-600">{item.quantity}× {item.name}</span>
              </div>
            ))}
            <div className="flex justify-between text-xs pt-1.5 border-t border-gray-100">
              <span className="text-gray-400">{order.delivery_type === 'pickup' ? '🏪 Retirada' : '🛵 Entrega'}</span>
              <span className="text-gray-400">{order.payment_method || '—'}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Client Detail Panel ───────────────────────────────────────────────────────

function ClientDetail({
  client, loyaltyGoal, onClose, onSave,
}: {
  client: ClientRecord;
  loyaltyGoal: number;
  onClose: () => void;
  onSave: (id: string, notes: string, tag: ClientTag) => void;
}) {
  const [notes, setNotes] = useState(client.notes || '');
  const [tag, setTag] = useState<ClientTag>(client.tag);
  const [tab, setTab] = useState<'info' | 'pedidos' | 'notas'>('info');
  const [saving, setSaving] = useState(false);

  const effectiveTag = autoTag({ ...client, tag });
  const delivered = client.orders.filter(o => o.status === 'DELIVERED');
  const totalSpent = delivered.reduce((s, o) => s + o.amount, 0);
  const avgTicket = delivered.length > 0 ? totalSpent / delivered.length : 0;
  const lastOrder = client.orders[0];

  const handleSave = async () => {
    setSaving(true);
    try { await onSave(client.id, notes, tag); }
    finally { setSaving(false); }
  };

  const waGreeting = `Olá ${client.name.split(' ')[0]}! 👋 Tudo bem? Aqui é da Gab's Doces 🍬`;

  return (
    <motion.div
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      transition={{ type: 'spring', damping: 28, stiffness: 260 }}
      className="fixed inset-0 z-50 bg-gray-50 flex flex-col md:static md:inset-auto md:rounded-2xl md:border md:border-gray-200 md:shadow-xl overflow-hidden"
    >
      {/* Header */}
      <div className="bg-white border-b border-gray-100 px-4 py-3 flex items-center gap-3 sticky top-0 z-10">
        <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-gray-100 text-gray-500">
          <ArrowLeft size={18} />
        </button>
        <div className="flex-1 min-w-0">
          <p className="font-black text-gray-800 truncate">{client.name}</p>
          <p className="text-xs text-gray-400">{client.phone}</p>
        </div>
        {client.phone && (
          <button
            onClick={() => openWhatsApp(client.phone, waGreeting)}
            className="flex items-center gap-1.5 px-3 py-2 bg-green-500 hover:bg-green-600 text-white rounded-xl text-xs font-bold"
          >
            <MessageCircle size={14} /> WhatsApp
          </button>
        )}
      </div>

      {/* Profile card */}
      <div className="bg-white border-b border-gray-100 px-4 py-4">
        <div className="flex items-center gap-3 mb-4">
          <Avatar name={client.name} size="lg" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              {(() => {
                const t = TAG_CFG[effectiveTag];
                const Icon = t.icon;
                return (
                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${t.bg} ${t.color}`}>
                    <Icon size={11} /> {t.label}
                  </span>
                );
              })()}
              <span className="text-xs text-gray-400">desde {timeAgo(client.firstSeen)}</span>
            </div>
            {client.address && (
              <p className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                <MapPin size={11} className="shrink-0" />
                <span className="truncate">{client.address}</span>
              </p>
            )}
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'Total gasto', value: `R$ ${fmt(totalSpent)}`, color: 'text-pink-700', bg: 'bg-pink-50' },
            { label: 'Pedidos', value: String(delivered.length), color: 'text-blue-700', bg: 'bg-blue-50' },
            { label: 'Ticket médio', value: `R$ ${fmt(avgTicket)}`, color: 'text-teal-700', bg: 'bg-teal-50' },
          ].map((k, i) => (
            <div key={i} className={`${k.bg} rounded-xl p-2.5 text-center`}>
              <p className={`text-base font-black ${k.color}`}>{k.value}</p>
              <p className="text-[10px] text-gray-500 mt-0.5">{k.label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border-b border-gray-100 px-4">
        <div className="flex gap-0">
          {([
            ['info', 'Resumo'],
            ['pedidos', `Pedidos (${client.orders.length})`],
            ['notas', 'Notas'],
          ] as [string, string][]).map(([id, label]) => (
            <button key={id} onClick={() => setTab(id as any)}
              className={`px-4 py-3 text-sm font-bold border-b-2 transition-colors ${tab === id ? 'border-pink-500 text-pink-600' : 'border-transparent text-gray-400 hover:text-gray-600'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto">
        {tab === 'info' && (
          <div className="p-4 space-y-4">
            {/* Loyalty */}
            {loyaltyGoal > 0 && (
              <LoyaltyBar count={delivered.length} goal={loyaltyGoal} />
            )}

            {/* Last order */}
            {lastOrder && (
              <div className="bg-white rounded-2xl border border-gray-100 p-4">
                <p className="text-xs font-bold text-gray-400 uppercase mb-3 flex items-center gap-2">
                  <Clock size={12} /> Último pedido
                </p>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-400">{timeAgo(lastOrder.created_at)}</p>
                    <p className="text-sm font-bold text-gray-700 mt-0.5">
                      {lastOrder.items?.map(i => `${i.quantity}× ${i.name}`).join(', ') || '—'}
                    </p>
                  </div>
                  <span className="font-black text-pink-600">R$ {fmt(lastOrder.amount)}</span>
                </div>
              </div>
            )}

            {/* Tag manual */}
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <p className="text-xs font-bold text-gray-400 uppercase mb-3 flex items-center gap-2">
                <Tag size={12} /> Classificação manual
              </p>
              <div className="flex flex-wrap gap-2">
                {(['none', 'vip', 'regular', 'novo', 'inativo'] as ClientTag[]).map(t => {
                  const cfg = TAG_CFG[t];
                  const Icon = cfg.icon;
                  return (
                    <button key={t} onClick={() => setTag(t)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${tag === t ? `${cfg.bg} ${cfg.color} ring-2 ring-offset-1 ring-pink-300` : 'bg-gray-50 text-gray-500 border-gray-200'}`}>
                      <Icon size={12} /> {cfg.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick actions */}
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <p className="text-xs font-bold text-gray-400 uppercase mb-3">Ações rápidas</p>
              <div className="space-y-2">
                {[
                  { label: '👋 Saudação', msg: waGreeting },
                  { label: '🎁 Oferecer desconto', msg: `Olá ${client.name.split(' ')[0]}! 🍬 Que saudade! Temos uma oferta especial pra você hoje. Manda mensagem!` },
                  { label: '⭐ Pedir avaliação', msg: `Olá ${client.name.split(' ')[0]}! Obrigada por comprar na Gab's Doces 🍬 Você pode me dar uma avaliação? Significa muito! 😊` },
                ].map((action, i) => (
                  client.phone ? (
                    <button key={i} onClick={() => openWhatsApp(client.phone, action.msg)}
                      className="w-full flex items-center justify-between px-3 py-2.5 bg-gray-50 hover:bg-green-50 rounded-xl text-sm font-medium text-gray-700 hover:text-green-700 border border-gray-100 hover:border-green-200 transition-all">
                      <span>{action.label}</span>
                      <MessageCircle size={14} className="text-gray-400" />
                    </button>
                  ) : null
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'pedidos' && (
          <div className="p-4 space-y-2">
            {client.orders.length === 0 ? (
              <div className="text-center py-12 text-gray-400">
                <ShoppingBag size={40} className="mx-auto mb-3 opacity-30" />
                <p className="text-sm">Nenhum pedido encontrado</p>
              </div>
            ) : (
              client.orders.map(order => (
                <OrderHistoryItem key={order.id} order={order} />
              ))
            )}
          </div>
        )}

        {tab === 'notas' && (
          <div className="p-4 space-y-3">
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <div className="flex items-center gap-2 mb-3">
                <StickyNote size={15} className="text-yellow-500" />
                <p className="text-sm font-bold text-gray-700">Anotações internas</p>
              </div>
              <textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                rows={5}
                placeholder="Ex: prefere doces com menos açúcar, mora em área de difícil acesso, sempre paga no PIX..."
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-700 resize-none focus:ring-2 focus:ring-pink-500 outline-none placeholder-gray-300"
              />
              <p className="text-xs text-gray-400 mt-1">Visível apenas internamente</p>
            </div>
            <button onClick={handleSave} disabled={saving}
              className="w-full py-3 bg-pink-500 hover:bg-pink-600 text-white rounded-xl font-bold text-sm disabled:opacity-50 transition-colors">
              {saving ? 'Salvando...' : '💾 Salvar anotações'}
            </button>
          </div>
        )}
      </div>

      {/* Save footer (always visible when changes) */}
      {(notes !== client.notes || tag !== client.tag) && tab !== 'notas' && (
        <div className="bg-white border-t border-gray-100 px-4 py-3">
          <button onClick={handleSave} disabled={saving}
            className="w-full py-2.5 bg-pink-500 hover:bg-pink-600 text-white rounded-xl font-bold text-sm disabled:opacity-50">
            {saving ? 'Salvando...' : '💾 Salvar alterações'}
          </button>
        </div>
      )}
    </motion.div>
  );
}

// ─── Client Card (lista) ───────────────────────────────────────────────────────

function ClientCard({ client, loyaltyGoal, onClick }: {
  client: ClientRecord;
  loyaltyGoal: number;
  onClick: () => void;
}) {
  const effectiveTag = autoTag(client);
  const tagCfg = TAG_CFG[effectiveTag];
  const TagIcon = tagCfg.icon;
  const delivered = client.orders.filter(o => o.status === 'DELIVERED');
  const totalSpent = delivered.reduce((s, o) => s + o.amount, 0);
  const loyaltyPct = loyaltyGoal > 0 ? Math.min(100, ((delivered.length % loyaltyGoal) / loyaltyGoal) * 100) : 0;

  return (
    <motion.button
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      onClick={onClick}
      className="w-full bg-white border border-gray-100 rounded-2xl p-4 shadow-sm hover:shadow-md hover:border-pink-200 transition-all text-left active:scale-[0.98]"
    >
      <div className="flex items-center gap-3">
        <Avatar name={client.name} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <p className="font-bold text-gray-800 truncate">{client.name}</p>
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${tagCfg.bg} ${tagCfg.color} shrink-0`}>
              <TagIcon size={9} /> {tagCfg.label}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs text-gray-400">
            <span className="flex items-center gap-1"><ShoppingBag size={11} /> {delivered.length} pedidos</span>
            <span className="font-bold text-pink-600">R$ {fmt(totalSpent)}</span>
            <span>{timeAgo(client.lastSeen)}</span>
          </div>
          {loyaltyGoal > 0 && (
            <div className="mt-2 h-1 bg-gray-100 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-pink-400 to-rose-400 rounded-full transition-all"
                style={{ width: `${loyaltyPct}%` }} />
            </div>
          )}
        </div>
        <ChevronRight size={16} className="text-gray-300 shrink-0" />
      </div>
    </motion.button>
  );
}

// ─── Main export ───────────────────────────────────────────────────────────────

export default function ClientesTab() {
  const [allOrders, setAllOrders] = useState<any[]>([]);
  const [savedClients, setSavedClients] = useState<Record<string, { notes: string; tag: ClientTag }>>({});
  const [loyaltyGoal, setLoyaltyGoal] = useState(10);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [segment, setSegment] = useState<Segment>('todos');
  const [selected, setSelected] = useState<ClientRecord | null>(null);

  // Carrega pedidos dos últimos 90 dias + settings
  const load = useCallback(async () => {
    setLoading(true);
    try {
      // Busca pedidos de múltiplos dias (últimos 90 dias em batches)
      const today = new Date();
      const dates: string[] = [];
      for (let i = 0; i < 90; i++) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        dates.push(d.toISOString().slice(0, 10));
      }

      // Batch de 10 dias por vez
      const allResults: any[] = [];
      for (let i = 0; i < dates.length; i += 10) {
        const batch = dates.slice(i, i + 10);
        const results = await Promise.all(
          batch.map(date => api.getOrders({ date }).catch(() => []))
        );
        results.forEach(r => allResults.push(...(r || [])));
      }

      // Remove duplicatas pelo id
      const seen = new Set<string>();
      const unique = allResults.filter(o => {
        if (seen.has(o.id)) return false;
        seen.add(o.id); return true;
      });
      setAllOrders(unique);

      // Settings para fidelidade
      try {
        const settings = await api.getSettings();
        if (settings?.loyalty_goal) setLoyaltyGoal(parseInt(settings.loyalty_goal) || 10);
      } catch { /* silencioso */ }

      // Clientes salvos (notas/tags)
      try {
        const clients = await api.getClients();
        if (Array.isArray(clients)) {
          const map: Record<string, { notes: string; tag: ClientTag }> = {};
          clients.forEach((c: any) => {
            const key = normalizePhone(c.phone || c.id || '');
            if (key) map[key] = { notes: c.notes || '', tag: c.tag || 'none' };
          });
          setSavedClients(map);
        }
      } catch { /* api.getClients pode não existir ainda */ }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Agrega clientes a partir dos pedidos
  const clients: ClientRecord[] = useMemo(() => {
    const map = new Map<string, ClientRecord>();

    allOrders.forEach(order => {
      const phone = normalizePhone(order.customer_phone || '');
      const key = phone || `nophone_${order.customer_name}`;

      if (!map.has(key)) {
        const saved = savedClients[phone] || { notes: '', tag: 'none' as ClientTag };
        map.set(key, {
          id: key,
          name: order.customer_name || 'Cliente sem nome',
          phone: order.customer_phone || '',
          address: order.address || '',
          orders: [],
          notes: saved.notes,
          tag: saved.tag,
          firstSeen: order.created_at,
          lastSeen: order.created_at,
        });
      }

      const client = map.get(key)!;
      // Atualiza nome/endereço com dados mais recentes
      if (order.customer_name) client.name = order.customer_name;
      if (order.address) client.address = order.address;

      // Timestamps
      if (order.created_at < client.firstSeen) client.firstSeen = order.created_at;
      if (order.created_at > client.lastSeen) client.lastSeen = order.created_at;

      client.orders.push({
        id: order.id,
        status: order.status,
        amount: order.amount || (order.amount_cents || 0) / 100,
        items: order.items || [],
        delivery_type: order.delivery_type,
        created_at: order.created_at,
        payment_method: order.payment_method,
      });
    });

    // Ordena pedidos de cada cliente do mais recente para o mais antigo
    map.forEach(client => {
      client.orders.sort((a, b) => b.created_at.localeCompare(a.created_at));
    });

    return Array.from(map.values()).sort((a, b) =>
      b.lastSeen.localeCompare(a.lastSeen)
    );
  }, [allOrders, savedClients]);

  // Aplica filtros
  const filtered = useMemo(() => {
    return clients.filter(c => {
      const tag = autoTag(c);
      const matchSeg = segment === 'todos' || tag === segment;
      const q = search.toLowerCase();
      const matchQ = !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q);
      return matchSeg && matchQ;
    });
  }, [clients, segment, search]);

  // Contagens por segmento
  const counts = useMemo(() => ({
    todos: clients.length,
    vip: clients.filter(c => autoTag(c) === 'vip').length,
    regular: clients.filter(c => autoTag(c) === 'regular').length,
    novo: clients.filter(c => autoTag(c) === 'novo').length,
    inativo: clients.filter(c => autoTag(c) === 'inativo').length,
  }), [clients]);

  // Métricas globais
  const metrics = useMemo(() => {
    const delivered = clients.flatMap(c => c.orders.filter(o => o.status === 'DELIVERED'));
    const totalRev = delivered.reduce((s, o) => s + o.amount, 0);
    const avgTicket = delivered.length > 0 ? totalRev / delivered.length : 0;
    const vips = clients.filter(c => autoTag(c) === 'vip').length;
    return { totalClients: clients.length, totalRev, avgTicket, vips };
  }, [clients]);

  // Salvar notas/tag
  const handleSave = async (id: string, notes: string, tag: ClientTag) => {
    const client = clients.find(c => c.id === id);
    if (!client) return;
    try {
      await api.saveClient?.({
        phone: client.phone,
        name: client.name,
        notes,
        tag,
      });
    } catch { /* saveClient pode não existir, salva só localmente */ }
    setSavedClients(prev => ({ ...prev, [id]: { notes, tag } }));
    if (selected?.id === id) {
      setSelected({ ...selected, notes, tag });
    }
  };

  // Segmentos config
  const SEGMENTS: { id: Segment; label: string; icon: React.ElementType; color: string }[] = [
    { id: 'todos', label: 'Todos', icon: Users, color: 'text-gray-600' },
    { id: 'vip', label: 'VIP', icon: Crown, color: 'text-yellow-600' },
    { id: 'regular', label: 'Regular', icon: UserCheck, color: 'text-blue-600' },
    { id: 'novo', label: 'Novos', icon: Sparkles, color: 'text-green-600' },
    { id: 'inativo', label: 'Inativos', icon: Clock, color: 'text-gray-400' },
  ];

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div className="relative w-14 h-14">
          <div className="animate-spin w-14 h-14 border-4 border-pink-200 border-t-pink-500 rounded-full" />
          <Users size={20} className="text-pink-500 absolute inset-0 m-auto" />
        </div>
        <p className="text-sm text-gray-400">Carregando clientes...</p>
      </div>
    );
  }

  return (
    <div className="relative">
      {/* Header */}
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <h2 className="text-2xl font-extrabold text-gray-800 flex items-center gap-2">
          <Users className="text-pink-500" /> Clientes
          <span className="text-base font-bold text-gray-400">({clients.length})</span>
        </h2>
        <button onClick={load}
          className="flex items-center gap-1.5 bg-pink-50 text-pink-600 px-3 py-2 rounded-xl text-sm font-bold hover:bg-pink-100">
          <RefreshCw size={14} /> Atualizar
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        {[
          { label: '👥 Total', value: String(metrics.totalClients), color: 'text-gray-700', bg: 'bg-gray-50 border-gray-200' },
          { label: '👑 VIPs', value: String(metrics.vips), color: 'text-yellow-700', bg: 'bg-yellow-50 border-yellow-200' },
          { label: '💰 Faturado', value: `R$ ${fmt(metrics.totalRev)}`, color: 'text-pink-700', bg: 'bg-pink-50 border-pink-200' },
          { label: '🎯 Ticket médio', value: `R$ ${fmt(metrics.avgTicket)}`, color: 'text-teal-700', bg: 'bg-teal-50 border-teal-200' },
        ].map((k, i) => (
          <div key={i} className={`${k.bg} border rounded-xl p-3`}>
            <p className="text-xs font-bold text-gray-500 mb-1">{k.label}</p>
            <p className={`text-xl font-black ${k.color}`}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* Busca */}
      <div className="relative mb-4">
        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          placeholder="Buscar por nome ou telefone..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-pink-500 outline-none bg-white"
        />
        {search && (
          <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
            <X size={15} />
          </button>
        )}
      </div>

      {/* Segmentos */}
      <div className="flex gap-1.5 mb-5 overflow-x-auto pb-1 scrollbar-none">
        {SEGMENTS.map(seg => {
          const Icon = seg.icon;
          const isActive = segment === seg.id;
          return (
            <button key={seg.id} onClick={() => setSegment(seg.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${isActive ? 'bg-pink-500 text-white shadow-sm' : 'bg-white border border-gray-200 text-gray-500 hover:border-pink-300 hover:text-pink-600'}`}>
              <Icon size={12} /> {seg.label}
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${isActive ? 'bg-white/20' : 'bg-gray-100 text-gray-500'}`}>
                {counts[seg.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Lista */}
      {filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <Users size={48} className="mx-auto mb-4 opacity-30" />
          <p className="font-medium">Nenhum cliente encontrado</p>
          {search && <p className="text-sm mt-1">Tente outro nome ou número</p>}
        </div>
      ) : (
        <div className="space-y-2">
          <AnimatePresence>
            {filtered.map(client => (
              <ClientCard
                key={client.id}
                client={client}
                loyaltyGoal={loyaltyGoal}
                onClick={() => setSelected(client)}
              />
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* Detail panel (mobile: fullscreen slide, desktop: pode ser side panel) */}
      <AnimatePresence>
        {selected && (
          <>
            {/* Overlay desktop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelected(null)}
              className="hidden md:block fixed inset-0 bg-black/30 z-40"
            />
            <div className="fixed inset-y-0 right-0 w-full md:w-[420px] z-50">
              <ClientDetail
                client={selected}
                loyaltyGoal={loyaltyGoal}
                onClose={() => setSelected(null)}
                onSave={handleSave}
              />
            </div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}