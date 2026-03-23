import { useEffect, useState, type ReactNode } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { CheckCircle, Clock, XCircle, ChefHat, Package, Truck, RefreshCw, ArrowLeft } from 'lucide-react';
import { motion } from 'motion/react';

const STATUS_CONFIG: Record<string, {
  icon: ReactNode; label: string; sub: string;
  color: string; bg: string; border: string; pulse: boolean;
}> = {
  CREATED: {
    icon: <Clock size={40} />,
    label: 'Pedido recebido',
    sub: 'Aguardando confirmação da loja...',
    color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200', pulse: true,
  },
  CONFIRMED: {
    icon: <CheckCircle size={40} />,
    label: 'Pedido confirmado! 🎉',
    sub: 'A Gab já sabe do seu pedido e vai começar em breve.',
    color: 'text-indigo-600', bg: 'bg-indigo-50', border: 'border-indigo-200', pulse: false,
  },
  PREPARING: {
    icon: <ChefHat size={40} />,
    label: 'Preparando com carinho 🍬',
    sub: 'Seu pedido está sendo feito agora!',
    color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-200', pulse: true,
  },
  READY: {
    icon: <Package size={40} />,
    label: 'Pronto! 📦',
    sub: 'Seu pedido está embalado e esperando.',
    color: 'text-teal-600', bg: 'bg-teal-50', border: 'border-teal-200', pulse: false,
  },
  DELIVERING: {
    icon: <Truck size={40} />,
    label: 'Saiu para entrega! 🛵',
    sub: 'Seu pedido está a caminho. Fique de olho!',
    color: 'text-purple-600', bg: 'bg-purple-50', border: 'border-purple-200', pulse: true,
  },
  DELIVERED: {
    icon: <CheckCircle size={40} />,
    label: 'Entregue! Obrigada 💖',
    sub: 'Bom proveito! Volte sempre 🍭',
    color: 'text-green-600', bg: 'bg-green-50', border: 'border-green-200', pulse: false,
  },
  CANCELED: {
    icon: <XCircle size={40} />,
    label: 'Pedido cancelado',
    sub: 'Entre em contato se tiver dúvidas.',
    color: 'text-red-500', bg: 'bg-red-50', border: 'border-red-200', pulse: false,
  },
  REFUNDED: {
    icon: <RefreshCw size={40} />,
    label: 'Reembolsado',
    sub: 'O valor será devolvido em breve.',
    color: 'text-gray-600', bg: 'bg-gray-50', border: 'border-gray-200', pulse: false,
  },
};

const FINAL_STATUSES = ['DELIVERED', 'CANCELED', 'REFUNDED'];

// EST-03: Adaptive polling — 10s for new orders, 30s after confirmed
// Stops after ~30 min (20 fast polls + 60 slow polls) or on final status
const FAST_INTERVAL_MS = 10_000;
const SLOW_INTERVAL_MS = 30_000;
const FAST_POLLS_MAX   = 20; // first ~3 min
const TOTAL_POLLS_MAX  = 80; // ~30 min total

export default function OrderStatus() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [order, setOrder]           = useState<any>(null);
  const [loading, setLoading]       = useState(true);
  const [pollingActive, setPolling] = useState(true);
  const [pollCount, setPollCount]   = useState(0);

  const fetchOrder = async () => {
    if (!id) return;
    try {
      const data = await api.getOrder(id);
      setOrder(data);
      setPollCount(c => c + 1);
      if (FINAL_STATUSES.includes(data?.status?.toUpperCase())) {
        setPolling(false);
      }
    } catch (err) {
      console.error('[OrderStatus] fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrder();
  }, [id]);

  useEffect(() => {
    if (!pollingActive || pollCount >= TOTAL_POLLS_MAX) return;
    const intervalMs = pollCount < FAST_POLLS_MAX ? FAST_INTERVAL_MS : SLOW_INTERVAL_MS;
    // EST-03: Pause polling when tab is hidden
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') fetchOrder();
    }, intervalMs);
    return () => clearInterval(t);
  }, [pollingActive, pollCount, id]);

  const fmt = (v: number) => (v || 0).toFixed(2).replace('.', ',');

  if (loading) {
    return (
      <div className="min-h-screen bg-pink-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin w-12 h-12 border-4 border-pink-500 border-t-transparent rounded-full mx-auto mb-4" />
          <p className="text-gray-500 font-medium">Carregando pedido...</p>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-pink-50 flex items-center justify-center">
        <div className="text-center">
          <XCircle className="text-red-400 mx-auto mb-4" size={48} />
          <h2 className="text-xl font-bold text-gray-800">Pedido não encontrado</h2>
          <button onClick={() => navigate('/')} className="mt-4 text-pink-600 font-bold">
            Voltar ao início
          </button>
        </div>
      </div>
    );
  }

  const status = order.status?.toUpperCase() || 'CREATED';
  const cfg    = STATUS_CONFIG[status] || STATUS_CONFIG['CREATED'];

  // Progress bar steps
  const STEPS = ['CREATED', 'CONFIRMED', 'PREPARING', 'READY', 'DELIVERING', 'DELIVERED'];
  const stepIdx = STEPS.indexOf(status);
  const progressPct = status === 'CANCELED' ? 0
    : stepIdx < 0 ? 10
    : Math.round(((stepIdx + 1) / STEPS.length) * 100);

  return (
    <div className="min-h-screen bg-pink-50 py-8 px-4 flex items-start justify-center">
      <div className="max-w-md w-full space-y-4">
        {/* Status Card */}
        <motion.div
          key={status}
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className={`${cfg.bg} ${cfg.border} border-2 rounded-2xl p-8 text-center`}
        >
          <motion.div
            animate={cfg.pulse ? { scale: [1, 1.08, 1] } : {}}
            transition={{ repeat: Infinity, duration: 1.8 }}
            className={`inline-flex ${cfg.color} mb-4`}
          >
            {cfg.icon}
          </motion.div>
          <h1 className={`text-2xl font-black ${cfg.color}`}>{cfg.label}</h1>
          <p className="text-sm text-gray-500 mt-2">{cfg.sub}</p>

          {/* Progress bar */}
          {status !== 'CANCELED' && status !== 'REFUNDED' && (
            <div className="mt-5">
              <div className="w-full h-2 bg-white/60 rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ duration: 0.6, ease: 'easeOut' }}
                  className="h-full bg-pink-500 rounded-full"
                />
              </div>
              <p className="text-xs text-gray-400 mt-1">{progressPct}% concluído</p>
            </div>
          )}

          {pollingActive && !FINAL_STATUSES.includes(status) && (
            <p className="text-xs text-gray-400 mt-3 flex items-center justify-center gap-1">
              <span className="inline-block w-1.5 h-1.5 bg-pink-400 rounded-full animate-pulse" />
              Atualizando automaticamente...
            </p>
          )}
        </motion.div>

        {/* Order Details */}
        <motion.div
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
          className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6"
        >
          <div className="flex justify-between items-center mb-4">
            <h2 className="font-bold text-gray-800">Pedido #{(id || '').slice(-6).toUpperCase()}</h2>
            <span className="text-2xl font-black text-pink-600">
              R$ {fmt(order.amount || (order.amount_cents || 0) / 100)}
            </span>
          </div>

          <div className="space-y-2 text-sm text-gray-600">
            <div className="flex justify-between">
              <span>Cliente</span>
              <span className="font-medium">{order.customer_name || '—'}</span>
            </div>
            <div className="flex justify-between">
              <span>Entrega</span>
              <span className="font-medium">{order.delivery_type === 'pickup' ? '🏪 Retirada' : '🛵 Entrega'}</span>
            </div>
            {order.payment_method && (
              <div className="flex justify-between">
                <span>Pagamento</span>
                <span className="font-medium uppercase">{order.payment_method}</span>
              </div>
            )}
          </div>

          {order.items?.length > 0 && (
            <div className="mt-4 pt-4 border-t border-gray-100">
              <p className="text-xs font-bold text-gray-500 uppercase mb-2">Itens</p>
              <div className="space-y-1">
                {order.items.map((item: any, i: number) => (
                  <div key={i} className="flex justify-between text-sm">
                    <span className="text-gray-700"><span className="font-bold">{item.quantity}×</span> {item.name || item.id}</span>
                    <span className="text-gray-500">R$ {fmt((item.price || 0) * (item.quantity || 1))}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </motion.div>

        {/* Actions */}
        <button
          onClick={() => navigate('/')}
          className="w-full flex items-center justify-center gap-2 bg-white border border-pink-200 text-pink-600 py-3 rounded-xl font-bold hover:bg-pink-50 transition-colors"
        >
          <ArrowLeft size={18} /> Fazer outro pedido
        </button>
      </div>
    </div>
  );
}
