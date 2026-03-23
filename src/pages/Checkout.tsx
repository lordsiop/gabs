import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { api } from '../services/api';
import {
  ArrowLeft, ArrowRight, MapPin, CheckCircle, Copy, Clock,
  Loader2, Navigation, User, Phone, Mail, MessageCircle,
  Bell, Smartphone, Edit2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { usePWA } from '../hooks/usePWA';
import { useAuth } from '../context/AuthContext';
import {
  getCustomerData, saveCustomerData,
  getLocalOrders, saveLocalOrder,
  type SavedCustomer,
} from '../lib/customerStorage';
import { PixQRCode } from '../components/PixQRCode';

type Step = 'info' | 'delivery' | 'payment' | 'processing' | 'pix' | 'done';

interface CustomerInfo { name: string; phone: string; email: string; notes: string }
interface DeliveryInfo { type: 'pickup' | 'delivery'; address: string; fee: number; fee_cents: number; calculated: boolean }

const fmt = (v: number) => (v || 0).toFixed(2).replace('.', ',');
const sanitizePhone = (p: string) => p.replace(/\D/g, '');
const waLink = (phone: string, msg: string) =>
  `https://wa.me/55${sanitizePhone(phone)}?text=${encodeURIComponent(msg)}`;

const WaIcon = () => (
  <svg className="w-5 h-5 fill-white shrink-0" viewBox="0 0 24 24">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

const STEPS_DISPLAY = [
  { key: 'info' as Step, label: 'Seus dados' },
  { key: 'delivery' as Step, label: 'Entrega' },
  { key: 'payment' as Step, label: 'Pagamento' },
];

function StepIndicator({ current, hasSkippedInfo }: { current: Step; hasSkippedInfo: boolean }) {
  const steps = hasSkippedInfo
    ? STEPS_DISPLAY.filter(s => s.key !== 'info')
    : STEPS_DISPLAY;
  const idx = steps.findIndex(s => s.key === current);

  return (
    <div className="flex items-center justify-center gap-1 mb-6">
      {steps.map((s, i) => (
        <div key={s.key} className="flex items-center gap-1">
          <div className="flex items-center gap-1.5">
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black border-2 transition-all ${
              i < idx ? 'bg-pink-500 border-pink-500 text-white' :
              i === idx ? 'border-pink-500 text-pink-600 bg-pink-50' :
              'border-gray-200 text-gray-300 bg-white'
            }`}>
              {i < idx ? '✓' : i + 1}
            </div>
            <span className={`text-xs font-bold hidden sm:block ${i <= idx ? 'text-pink-600' : 'text-gray-300'}`}>
              {s.label}
            </span>
          </div>
          {i < steps.length - 1 && (
            <div className={`w-6 sm:w-10 h-0.5 mx-1 ${i < idx ? 'bg-pink-400' : 'bg-gray-200'}`} />
          )}
        </div>
      ))}
    </div>
  );
}

function NotificationRequest({ orderId }: { orderId: string }) {
  const [status, setStatus] = useState<NotificationPermission>(() =>
    'Notification' in window ? Notification.permission : 'denied'
  );
  if (status === 'denied') return null;
  if (status === 'granted') return (
    <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-sm font-bold text-green-700">
      <Bell size={16} className="fill-green-500 shrink-0" />
      Notificações ativadas! Vamos te avisar sobre o pedido.
    </div>
  );
  return (
    <button
      onClick={async () => {
        const r = await Notification.requestPermission();
        setStatus(r);
        if (r === 'granted') new Notification("Gab's Doces 🍬", { body: `Pedido #${orderId} confirmado!`, icon: '/icons/icon-192.png' });
      }}
      className="w-full flex items-center gap-3 bg-purple-50 border border-purple-200 rounded-xl px-4 py-3 text-left hover:bg-purple-100 transition-colors"
    >
      <Bell size={20} className="text-purple-500 shrink-0" />
      <div>
        <p className="font-bold text-purple-700 text-sm">Ativar notificações do pedido</p>
        <p className="text-xs text-purple-400 mt-0.5">Saiba quando seu pedido sair para entrega</p>
      </div>
    </button>
  );
}

function PWAInstallCard({ onInstall }: { onInstall: () => Promise<boolean> }) {
  const [done, setDone] = useState(false);
  if (done) return (
    <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-sm font-bold text-green-700">
      <Smartphone size={16} className="shrink-0" /> App instalado 🎉
    </div>
  );
  return (
    <button
      onClick={async () => { if (await onInstall()) setDone(true); }}
      className="w-full flex items-center gap-3 bg-gradient-to-r from-pink-50 to-rose-50 border border-pink-200 rounded-xl px-4 py-3 text-left hover:from-pink-100 hover:to-rose-100 transition-colors"
    >
      <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-pink-500 to-rose-500 flex items-center justify-center text-2xl shadow-sm shrink-0">🍬</div>
      <div className="flex-1 min-w-0">
        <p className="font-bold text-pink-700 text-sm">Adicionar Gab's ao celular</p>
        <p className="text-xs text-pink-400 mt-0.5">Peça sem abrir o navegador</p>
      </div>
      <span className="text-xs bg-pink-500 text-white px-3 py-1 rounded-full font-bold shrink-0">Instalar</span>
    </button>
  );
}

function LoginUpsell({ name, phone, onDismiss }: { name: string; phone: string; onDismiss: () => void }) {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [form, setForm] = useState({ email: '', password: '', birthday: '' });
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const { login, register } = useAuth();

  const submit = async () => {
    if (!form.email || form.password.length < 6) { setError('Preencha e-mail e senha (mínimo 6 caracteres).'); return; }
    setLoading(true); setError('');
    try {
      if (mode === 'register') {
        await register({ name, phone, email: form.email, password: form.password, birthday: form.birthday });
      } else {
        await login(form.email, form.password);
      }
      setDone(true);
    } catch (e: any) {
      setError(e.message || (mode === 'login' ? 'Erro ao entrar.' : 'Erro ao criar conta.'));
    } finally { setLoading(false); }
  };

  if (done) return (
    <div className="bg-gradient-to-br from-pink-50 to-rose-50 border border-pink-200 rounded-2xl p-5 text-center">
      <p className="text-3xl mb-2">🎉</p>
      <p className="font-black text-pink-700">{mode === 'login' ? 'Login realizado!' : 'Conta criada!'} Bem-vinda, {name.split(' ')[0]}!</p>
      <p className="text-sm text-pink-500 mt-1">Na próxima vez seu pedido voa — sem digitar nada. 🍬</p>
    </div>
  );

  return (
    <div className="bg-white border border-pink-100 rounded-2xl p-5 shadow-sm">
      <div className="flex justify-between items-start mb-3">
        <div>
          <p className="font-black text-gray-800">Salvar meus dados 🍬</p>
          <p className="text-xs text-gray-400 mt-0.5">Na próxima vez, pede em 2 toques</p>
        </div>
        <button onClick={onDismiss} className="text-gray-300 hover:text-gray-500 text-xl leading-none p-1">×</button>
      </div>

      <div className="flex bg-gray-100 p-1 rounded-xl mb-4">
        <button
          onClick={() => { setMode('register'); setError(''); }}
          className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-colors ${mode === 'register' ? 'bg-white shadow text-pink-600' : 'text-gray-500 hover:text-gray-700'}`}
        >
          Criar Conta
        </button>
        <button
          onClick={() => { setMode('login'); setError(''); }}
          className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-colors ${mode === 'login' ? 'bg-white shadow text-pink-600' : 'text-gray-500 hover:text-gray-700'}`}
        >
          Já tenho conta
        </button>
      </div>

      <div className="space-y-2">
        <input type="email" placeholder="Seu e-mail" value={form.email} name="email" autoComplete="email"
          onChange={e => setForm({ ...form, email: e.target.value })}
          className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
        <input type="password" placeholder="Senha (mínimo 6 caracteres)" value={form.password} name="password"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          onChange={e => setForm({ ...form, password: e.target.value })}
          className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
        
        {mode === 'register' && (
          <div>
            <label className="block text-xs text-gray-400 mb-1 ml-1">Aniversário (para o mimo 🎂)</label>
            <input type="date" value={form.birthday}
              onChange={e => setForm({ ...form, birthday: e.target.value })}
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
          </div>
        )}

        {error && <p className="text-red-500 text-xs">{error}</p>}
        <button onClick={submit} disabled={loading || googleLoading}
          className="w-full bg-pink-500 text-white py-3 mt-1 rounded-xl font-bold text-sm hover:bg-pink-600 transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
          {loading && <Loader2 size={14} className="animate-spin" />}
          {mode === 'login' ? 'Fazer Login' : 'Criar conta grátis'}
        </button>
      </div>
    </div>
  );
}

function OrderSummary({ cart, totalPrice, delivery }: { cart: any[]; totalPrice: number; delivery: DeliveryInfo }) {
  const total = totalPrice + delivery.fee;
  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm mb-4">
      <p className="text-xs font-bold text-gray-400 uppercase mb-2">Resumo</p>
      <div className="space-y-1">
        {cart.map(item => (
          <div key={item.id} className="flex justify-between text-sm">
            <span className="text-gray-600">{item.quantity}× {item.name}</span>
            <span className="text-gray-500">R$ {fmt(item.price * item.quantity)}</span>
          </div>
        ))}
      </div>
      <div className="border-t border-gray-100 mt-3 pt-3 space-y-1">
        <div className="flex justify-between text-sm text-gray-400">
          <span>Subtotal</span><span>R$ {fmt(totalPrice)}</span>
        </div>
        {delivery.type === 'delivery' && (
          <div className="flex justify-between text-sm text-gray-400">
            <span>Entrega</span>
            <span>{delivery.calculated ? `R$ ${fmt(delivery.fee)}` : 'A calcular'}</span>
          </div>
        )}
        <div className="flex justify-between font-black text-gray-800">
          <span>Total</span>
          <span className="text-pink-600">R$ {fmt(total)}</span>
        </div>
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function Checkout() {
  const navigate = useNavigate();
  const { cart, totalPrice, clearCart, updateQuantity } = useCart();
  const { canInstall, install } = usePWA();
  const { user } = useAuth();

  // Saved customer data from previous session
  const savedCustomer = getCustomerData();
  const hasUserData = !!(user || (savedCustomer?.name && savedCustomer?.phone));

  const [step, setStep] = useState<Step>(() => hasUserData ? 'delivery' : 'info');
  const [info, setInfo] = useState<CustomerInfo>({
    name:  user?.name  || savedCustomer?.name  || '',
    phone: user?.phone || savedCustomer?.phone || '',
    email: user?.email || savedCustomer?.email || '',
    notes: '',
  });
  const [delivery, setDelivery] = useState<DeliveryInfo>({
    type: 'pickup', address: savedCustomer?.address || '', fee: 0, fee_cents: 0, calculated: false,
  });
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'cash' | 'card'>('pix');
  const [storePhone, setStorePhone] = useState('');
  const [orderId, setOrderId] = useState('');
  const [pixData, setPixData] = useState<any>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [calculating, setCalculating] = useState(false);
  const [submitting, setSubmitting] = useState(false); // BUG-05: prevent duplicate submits
  const [showLogin, setShowLogin] = useState(true);
  const [countdown, setCountdown] = useState(1800);
  const [finalAmount, setFinalAmount] = useState(0);
  const [orderItemsLine, setOrderItemsLine] = useState('');
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const idempotencyKey = useRef(crypto.randomUUID()); // BUG-05: unique per checkout session
  const [editingInfo, setEditingInfo] = useState(false);

  const total = finalAmount || (totalPrice + delivery.fee);

  useEffect(() => {
    if (cart.length === 0 && step === 'info') navigate('/');
    api.getSettings().then((s: any) => setStorePhone(s?.whatsapp || s?.phone || ''));
  }, []);

  useEffect(() => {
    if (step !== 'pix') return;
    countdownRef.current = setInterval(() => {
      setCountdown(c => { if (c <= 1) { clearInterval(countdownRef.current!); return 0; } return c - 1; });
    }, 1000);
    return () => { if (countdownRef.current) clearInterval(countdownRef.current); };
  }, [step]);

  const fmtCountdown = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  const calcFeeByLocation = () => {
    if (!navigator.geolocation) { alert('Geolocalização não disponível.'); return; }
    setCalculating(true);
    navigator.geolocation.getCurrentPosition(
      async pos => {
        try {
          const r = await api.calculateDelivery(pos.coords.latitude, pos.coords.longitude);
          setDelivery(d => ({ ...d, fee: r.fee_cents / 100, fee_cents: r.fee_cents, calculated: true }));
        } catch { setError('Erro ao calcular taxa. Tente novamente.'); }
        finally { setCalculating(false); }
      },
      () => { setCalculating(false); alert('Permita o acesso à localização.'); }
    );
  };

  const validateInfo = () => {
    if (!info.name.trim() || !info.phone.trim()) { setError('Nome e WhatsApp são obrigatórios.'); return false; }
    if (sanitizePhone(info.phone).length < 10) { setError('Número inválido.'); return false; }
    setError(''); return true;
  };

  const validateDelivery = () => {
    if (delivery.type === 'delivery' && !delivery.address.trim()) { setError('Informe seu endereço completo.'); return false; }
    setError(''); return true;
  };

  const saveInfoAndAdvance = () => {
    if (!validateInfo()) return;
    // Save to localStorage for future sessions (if not logged in)
    if (!user) {
      saveCustomerData({ name: info.name, phone: info.phone, email: info.email, address: delivery.address });
    }
    setStep('delivery');
  };

  const submitOrder = async () => {
    // BUG-05: Prevent duplicate orders from double-click
    if (submitting) return;
    setSubmitting(true);
    setStep('processing');
    setError('');
    try {
      // Persist address too
      if (!user) saveCustomerData({ name: info.name, phone: info.phone, email: info.email, address: delivery.address });

      const orderItems = cart.map(i => ({ id: i.id, name: i.name, quantity: i.quantity, price: i.price }));
      const currentTotal = totalPrice + delivery.fee;
      
      const order = await api.createOrder({
        customer_name: info.name,
        customer_phone: info.phone,
        customer_email: info.email || undefined,
        delivery_type: delivery.type,
        address: delivery.address,
        delivery_fee_cents: delivery.fee_cents,
        subtotal_cents: Math.round(totalPrice * 100),
        payment_method: paymentMethod,
        notes: info.notes,
        items: orderItems,
        amount_cents: Math.round(currentTotal * 100),
        idempotency_key: idempotencyKey.current, // BUG-05: backend deduplication
      });

      setOrderId(order.id);
      setFinalAmount(currentTotal);
      setOrderItemsLine(cart.map(i => `${i.quantity}x ${i.name}`).join(', '));

      // Save order to localStorage (guests)
      if (!user) {
        saveLocalOrder({
          id: order.id,
          createdAt: new Date().toISOString(),
          items: cart.map(i => ({ name: i.name, quantity: i.quantity, price: i.price })),
          total,
          status: 'CREATED',
          deliveryType: delivery.type,
          paymentMethod,
        });
      }

      if (paymentMethod === 'pix') {
        const pix = await api.createPixPayment({ order_id: order.id, payer: { email: info.email || undefined }, amount: total });
        setPixData(pix);
        clearCart();
        setStep('pix');
      } else {
        clearCart();
        setStep('done');
      }
    } catch (e: any) {
      if (e.status === 409 || e.code === 'OUT_OF_STOCK') {
        const esgotados: string[] = (e.items || []).map(
          (i: any) => `${i.name} (pedido: ${i.requested}, disponível: ${i.available})`
        );

        for (const item of (e.items || [])) {
          if (item.available === 0) {
            // Find the product in cart to get ID (item.name match)
            const cartItem = cart.find(c => c.name === item.name);
            if (cartItem) updateQuantity(cartItem.id, 0);
          } else {
            const cartItem = cart.find(c => c.name === item.name);
            if (cartItem) updateQuantity(cartItem.id, item.available);
          }
        }

        setError(
          esgotados.length > 0
            ? `Alguns produtos esgotaram antes de você finalizar:\n${esgotados.join('\n')}\n\nAtualizamos seu carrinho. Por favor revise.`
            : 'Um ou mais itens do seu pedido esgotaram. Por favor revise o carrinho.'
        );
      } else {
        setError(e.message || 'Erro ao processar pedido. Tente novamente.');
      }
      setStep('payment');
      setSubmitting(false); // Allow retry on error
    }
  };

  const copyPix = () => {
    navigator.clipboard.writeText(pixData?.qr_code || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const upsells = (id: string) => (
    <div className="space-y-3">
      <NotificationRequest orderId={id} />
      {canInstall && <PWAInstallCard onInstall={install} />}
      {!user && showLogin && <LoginUpsell name={info.name} phone={info.phone} onDismiss={() => setShowLogin(false)} />}
    </div>
  );

  const goBack = () => {
    const map: Partial<Record<Step, Step>> = {
      delivery: hasUserData && !editingInfo ? 'delivery' : 'info',
      payment: 'delivery',
    };
    // Special: going back from delivery when we skipped info → go to info only if user wants to edit
    if (step === 'delivery') { setError(''); setStep('info'); return; }
    const prev = map[step];
    if (prev) { setError(''); setStep(prev); }
    else navigate('/');
  };

  return (
    <div className="min-h-screen bg-pink-50 py-6 px-4">
      <div className="max-w-md mx-auto">

        {/* Header */}
        {!['processing', 'pix', 'done'].includes(step) && (
          <div className="flex items-center gap-3 mb-6">
            <button onClick={goBack} className="p-2 rounded-xl bg-white border border-gray-100 shadow-sm text-gray-400 hover:text-gray-600 transition-colors">
              <ArrowLeft size={18} />
            </button>
            <div>
              <h1 className="text-xl font-black text-gray-800">Finalizar Pedido</h1>
              <p className="text-xs text-gray-400">Gab's Doces 🍬</p>
            </div>
          </div>
        )}

        {['info', 'delivery', 'payment'].includes(step) && (
          <StepIndicator current={step} hasSkippedInfo={hasUserData && step !== 'info'} />
        )}

        <AnimatePresence mode="wait">

          {/* ── INFO ─────────────────────────────────────────────────────── */}
          {step === 'info' && (
            <motion.div key="info" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}>
              <OrderSummary cart={cart} totalPrice={totalPrice} delivery={delivery} />

              {/* If user/savedCustomer — show summary + edit option */}
              {hasUserData && !editingInfo ? (
                <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <p className="font-bold text-gray-800">Seus dados salvos</p>
                    <button onClick={() => setEditingInfo(true)} className="flex items-center gap-1 text-xs text-pink-500 font-bold hover:underline">
                      <Edit2 size={12} /> Editar
                    </button>
                  </div>
                  <div className="space-y-2 text-sm text-gray-600">
                    <p><span className="font-medium">Nome:</span> {info.name}</p>
                    <p><span className="font-medium">WhatsApp:</span> {info.phone}</p>
                    {info.email && <p><span className="font-medium">E-mail:</span> {info.email}</p>}
                  </div>
                  {user && (
                    <div className="mt-3 bg-green-50 border border-green-200 rounded-xl px-3 py-2 text-xs text-green-700 font-bold flex items-center gap-1.5">
                      <CheckCircle size={13} /> Conta verificada — pedido vinculado ao seu perfil
                    </div>
                  )}
                  <button
                    onClick={() => { setError(''); setStep('delivery'); }}
                    className="mt-4 w-full bg-pink-500 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-pink-600 transition-colors"
                  >
                    Continuar <ArrowRight size={16} />
                  </button>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm space-y-4">
                  <h2 className="font-bold text-gray-800">
                    {editingInfo ? 'Editar seus dados' : 'Seus dados'}
                  </h2>
                  {([
                    { field: 'name' as const, label: 'Nome completo *', placeholder: 'Seu nome', type: 'text', icon: <User size={14} /> },
                    { field: 'phone' as const, label: 'WhatsApp *', placeholder: '(00) 9 0000-0000', type: 'tel', icon: <Phone size={14} /> },
                    { field: 'email' as const, label: 'E-mail (opcional)', placeholder: 'seu@email.com', type: 'email', icon: <Mail size={14} /> },
                  ]).map(({ field, label, placeholder, type, icon }) => (
                    <div key={field}>
                      <label className="block text-xs font-bold text-gray-500 mb-1">{label}</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300">{icon}</span>
                        <input type={type} value={info[field]} onChange={e => setInfo({ ...info, [field]: e.target.value })}
                          placeholder={placeholder}
                          className="w-full pl-9 pr-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                      </div>
                    </div>
                  ))}
                  <div>
                    <label className="block text-xs font-bold text-gray-500 mb-1">Observações (opcional)</label>
                    <textarea value={info.notes} onChange={e => setInfo({ ...info, notes: e.target.value })} rows={2}
                      placeholder="Ex: sem açúcar, sabor preferido..."
                      className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none resize-none" />
                  </div>
                  {error && (
                    <div className="bg-red-50 border border-red-200 rounded-xl p-3">
                      {error.split('\n').map((line, i) => (
                        <p key={i} className="text-red-600 text-xs font-medium leading-relaxed">{line}</p>
                      ))}
                    </div>
                  )}
                  <button onClick={saveInfoAndAdvance}
                    className="w-full bg-pink-500 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-pink-600 transition-colors">
                    Continuar <ArrowRight size={16} />
                  </button>
                </div>
              )}
            </motion.div>
          )}

          {/* ── DELIVERY ─────────────────────────────────────────────────── */}
          {step === 'delivery' && (
            <motion.div key="delivery" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}>
              <OrderSummary cart={cart} totalPrice={totalPrice} delivery={delivery} />
              <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm space-y-4">
                <h2 className="font-bold text-gray-800">Como prefere receber?</h2>
                <div className="grid grid-cols-2 gap-3">
                  {(['pickup', 'delivery'] as const).map(t => (
                    <button key={t} onClick={() => setDelivery({ ...delivery, type: t, fee: t === 'pickup' ? 0 : delivery.fee, fee_cents: t === 'pickup' ? 0 : delivery.fee_cents, calculated: t === 'pickup' ? false : delivery.calculated })}
                      className={`flex flex-col items-center gap-2 p-4 border-2 rounded-2xl font-bold text-sm transition-all ${delivery.type === t ? 'border-pink-500 bg-pink-50 text-pink-700' : 'border-gray-100 text-gray-500 hover:border-pink-200'}`}>
                      <span className="text-3xl">{t === 'pickup' ? '🏪' : '🛵'}</span>
                      <span>{t === 'pickup' ? 'Retirada' : 'Entrega'}</span>
                      {t === 'pickup' && <span className="text-[10px] font-bold text-green-600 bg-green-100 px-2 py-0.5 rounded-full">Grátis</span>}
                    </button>
                  ))}
                </div>

                {delivery.type === 'delivery' && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="space-y-3 overflow-hidden">
                    <div>
                      <label className="block text-xs font-bold text-gray-500 mb-1">Endereço completo *</label>
                      <div className="relative">
                        <MapPin size={14} className="absolute left-3 top-3 text-gray-300" />
                        <textarea value={delivery.address} onChange={e => setDelivery({ ...delivery, address: e.target.value })}
                          placeholder="Rua, número, bairro, complemento..." rows={2}
                          className="w-full pl-9 pr-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-pink-500 outline-none resize-none" />
                      </div>
                    </div>
                    <button onClick={calcFeeByLocation} disabled={calculating}
                      className="w-full flex items-center justify-center gap-2 bg-blue-50 border border-blue-200 text-blue-600 py-2.5 rounded-xl font-bold text-sm hover:bg-blue-100 transition-colors disabled:opacity-60">
                      {calculating ? <Loader2 size={14} className="animate-spin" /> : <Navigation size={14} />}
                      {calculating ? 'Calculando...' : 'Calcular taxa pela minha localização'}
                    </button>
                    {delivery.calculated ? (
                      <div className="bg-green-50 border border-green-200 rounded-xl p-3 flex items-center gap-2 text-sm text-green-700 font-bold">
                        <CheckCircle size={15} /> Taxa de entrega: R$ {fmt(delivery.fee)}
                      </div>
                    ) : (
                      <p className="text-xs text-gray-400 text-center">A taxa será combinada pelo WhatsApp se não calcular agora.</p>
                    )}
                  </motion.div>
                )}

                {error && (
                  <div className="bg-red-50 border border-red-200 rounded-xl p-3">
                    {error.split('\n').map((line, i) => (
                      <p key={i} className="text-red-600 text-xs font-medium leading-relaxed">{line}</p>
                    ))}
                  </div>
                )}
                <button onClick={() => { if (validateDelivery()) setStep('payment'); }}
                  className="w-full bg-pink-500 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-pink-600 transition-colors">
                  Continuar <ArrowRight size={16} />
                </button>
              </div>
            </motion.div>
          )}

          {/* ── PAYMENT ──────────────────────────────────────────────────── */}
          {step === 'payment' && (
            <motion.div key="payment" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}>
              <OrderSummary cart={cart} totalPrice={totalPrice} delivery={delivery} />
              <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm space-y-4">
                <h2 className="font-bold text-gray-800">Forma de pagamento</h2>
                <div className="space-y-2.5">
                  {[
                    { id: 'pix' as const, emoji: '⚡', label: 'PIX', desc: 'Pague agora — confirmação imediata' },
                    { id: 'cash' as const, emoji: '💵', label: 'Dinheiro', desc: `Pague na ${delivery.type === 'pickup' ? 'retirada' : 'entrega'}` },
                    { id: 'card' as const, emoji: '💳', label: 'Cartão', desc: `Maquininha na ${delivery.type === 'pickup' ? 'retirada' : 'entrega'}` },
                  ].map(opt => (
                    <button key={opt.id} onClick={() => setPaymentMethod(opt.id)}
                      className={`w-full flex items-center gap-4 p-4 border-2 rounded-2xl transition-all text-left ${paymentMethod === opt.id ? 'border-pink-500 bg-pink-50' : 'border-gray-100 hover:border-pink-200'}`}>
                      <span className="text-2xl">{opt.emoji}</span>
                      <div className="flex-1">
                        <p className={`font-bold text-sm ${paymentMethod === opt.id ? 'text-pink-700' : 'text-gray-700'}`}>{opt.label}</p>
                        <p className="text-xs text-gray-400 mt-0.5">{opt.desc}</p>
                      </div>
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${paymentMethod === opt.id ? 'border-pink-500 bg-pink-500' : 'border-gray-200'}`}>
                        {paymentMethod === opt.id && <div className="w-2 h-2 bg-white rounded-full" />}
                      </div>
                    </button>
                  ))}
                </div>

                {paymentMethod === 'pix' && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-700 font-medium">
                    💡 Após pagar, envie o comprovante no WhatsApp com o número do pedido.
                  </div>
                )}

                {error && (
                  <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-2">
                    {error.split('\n').map((line, i) => (
                      <p key={i} className="text-red-600 text-xs font-medium leading-relaxed">{line}</p>
                    ))}
                  </div>
                )}
                <button onClick={submitOrder}
                  className="w-full bg-pink-500 text-white py-4 rounded-xl font-black text-base flex items-center justify-center gap-2 hover:bg-pink-600 transition-colors shadow-sm">
                  Confirmar pedido · R$ {fmt(total)}
                </button>
              </div>
            </motion.div>
          )}

          {/* ── PROCESSING ───────────────────────────────────────────────── */}
          {step === 'processing' && (
            <motion.div key="processing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center py-20 text-center">
              <div className="animate-spin w-14 h-14 border-4 border-pink-500 border-t-transparent rounded-full mb-6" />
              <p className="font-bold text-gray-700 text-lg">Processando seu pedido...</p>
              <p className="text-sm text-gray-400 mt-1">Aguarde um momento 💖</p>
            </motion.div>
          )}

          {/* ── PIX ──────────────────────────────────────────────────────── */}
          {step === 'pix' && pixData && (
            <motion.div key="pix" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="space-y-4">
              <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm text-center">
                <div className="inline-flex items-center gap-2 bg-green-100 text-green-700 px-4 py-1.5 rounded-full font-bold text-sm mb-4">
                  <CheckCircle size={15} /> Pedido #{orderId} criado!
                </div>
                <h2 className="text-xl font-black text-gray-800 mb-1">Pague com PIX</h2>
                <p className="text-3xl font-black text-pink-600 mb-1">R$ {fmt(total)}</p>
                {countdown > 0 && (
                  <p className="text-xs text-gray-400 flex items-center justify-center gap-1 mb-4">
                    <Clock size={12} /> Expira em {fmtCountdown(countdown)}
                  </p>
                )}
                {/* EST-02: render QR from EMV string locally (no external API dependency) */}
                {pixData.qr_code ? (
                  <div className="flex justify-center mb-4">
                    <div className="p-3 bg-white border-2 border-gray-100 rounded-2xl shadow-sm inline-block">
                      <PixQRCode value={pixData.qr_code} size={208} />
                    </div>
                  </div>
                ) : pixData.qr_code_base64 ? (
                  <div className="flex justify-center mb-4">
                    <div className="p-3 bg-white border-2 border-gray-100 rounded-2xl shadow-sm inline-block">
                      <img src={`data:image/png;base64,${pixData.qr_code_base64}`} alt="QR Code PIX" className="w-52 h-52" />
                    </div>
                  </div>
                ) : null}
                {pixData.qr_code && (
                  <button onClick={copyPix}
                    className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-bold text-sm transition-colors mb-4 ${copied ? 'bg-green-100 text-green-700 border border-green-200' : 'bg-gray-50 border border-gray-200 text-gray-600 hover:bg-gray-100'}`}>
                    {copied ? <CheckCircle size={15} /> : <Copy size={15} />}
                    {copied ? 'Código copiado!' : 'Copiar código PIX'}
                  </button>
                )}
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-left text-sm mb-4 space-y-1">
                  <p className="font-bold text-amber-800">📋 Após pagar:</p>
                  <p className="text-amber-700">1. Tire um print do comprovante</p>
                  <p className="text-amber-700">2. Envie no WhatsApp com <strong>Pedido #{orderId}</strong></p>
                </div>
                {storePhone && (
                  <a href={waLink(storePhone, `Olá Gab! 😊 Segue o comprovante do Pedido #${orderId.toUpperCase()}.\n\n🍬 Itens: ${orderItemsLine}\n💰 Total: R$ ${fmt(total)}\n📍 Modo: ${delivery.type === 'pickup' ? 'Retirada' : 'Entrega'}`)}
                    target="_blank" rel="noopener noreferrer"
                    className="w-full flex items-center justify-center gap-2 bg-green-500 text-white py-3.5 rounded-xl font-bold hover:bg-green-600 transition-colors mb-3">
                    <WaIcon /> Enviar comprovante no WhatsApp
                  </a>
                )}
                <button onClick={() => navigate(`/order/${orderId}`)}
                  className="w-full flex items-center justify-center gap-2 text-pink-600 border border-pink-200 py-2.5 rounded-xl font-bold text-sm hover:bg-pink-50 transition-colors">
                  <Clock size={15} /> Acompanhar status do pedido
                </button>
              </div>
              {upsells(orderId)}
            </motion.div>
          )}

          {/* ── DONE ─────────────────────────────────────────────────────── */}
          {step === 'done' && (
            <motion.div key="done" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="space-y-4">
              <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm text-center">
                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', delay: 0.15 }}
                  className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle size={40} className="text-green-500" />
                </motion.div>
                <h2 className="text-2xl font-black text-gray-800 mb-1">Pedido confirmado! 🍬</h2>
                <p className="text-gray-400 text-sm mb-4">
                  Pague na {delivery.type === 'pickup' ? 'retirada' : 'entrega'} com{' '}
                  {paymentMethod === 'cash' ? 'dinheiro 💵' : 'cartão 💳'}
                </p>
                <div className="bg-pink-50 border border-pink-100 rounded-xl p-3 inline-block mb-5">
                  <p className="text-xs text-pink-400 font-bold">Seu número de pedido</p>
                  <p className="text-3xl font-black text-pink-600">#{orderId}</p>
                </div>
                {storePhone && (
                  <a href={waLink(storePhone, `Olá Gab! 😊 Fiz o Pedido #${orderId.toUpperCase()} no site.\n\n🍬 Itens: ${orderItemsLine}\n💰 Total: R$ ${fmt(total)}\n📍 Modo: ${delivery.type === 'pickup' ? 'Retirada' : 'Entrega'}\n💳 Pagamento: ${paymentMethod.toUpperCase()}\n\nConfirma para mim?`)}
                    target="_blank" rel="noopener noreferrer"
                    className="w-full flex items-center justify-center gap-2 bg-green-500 text-white py-3.5 rounded-xl font-bold hover:bg-green-600 transition-colors mb-3">
                    <WaIcon /> Falar com a loja no WhatsApp
                  </a>
                )}
                <button onClick={() => navigate(`/order/${orderId}`)}
                  className="w-full flex items-center justify-center gap-2 text-pink-600 border border-pink-200 py-2.5 rounded-xl font-bold text-sm hover:bg-pink-50 transition-colors">
                  <Clock size={15} /> Acompanhar status do pedido
                </button>
              </div>
              {upsells(orderId)}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
