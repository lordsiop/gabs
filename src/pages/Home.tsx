import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart, Product } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import {
  ShoppingCart, Plus, Minus, Star, Heart,
  Thermometer, Bike, Clock, ChevronDown, ChevronUp,
  X, Info, History, Package, ChevronRight, AlertCircle,
  Menu, LogOut, Gift, PartyPopper, User, Loader2
} from 'lucide-react';
import { AuthModal } from '../components/AuthModal';
import { motion, AnimatePresence } from 'motion/react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { EffectCoverflow, Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/effect-coverflow';
import 'swiper/css/pagination';
import { useStockPolling } from '../hooks/useStockPolling';

// ─── Constantes ──────────────────────────────────────────────────────────────
const GALLERY_COUNT = 8;
const formatImageName = (num: number) => num.toString().padStart(2, '0');

// ─── Tipos ───────────────────────────────────────────────────────────────────
interface Category {
  id: string;
  title: string;
  price: number;
  description?: string;
  ingredients?: string[];
  items: Product[];
}

interface SelectedProduct extends Product {
  price: number;
  categoryTitle: string;
  ingredients?: string[];
  description?: string;
  image_url?: string;
}

// Estrutura de um pedido salvo no localStorage
export interface SavedOrder {
  id: string;
  createdAt: string; // ISO string
  items: { name: string; quantity: number; price: number }[];
  total: number;
  status: 'pending' | 'confirmed' | 'preparing' | 'delivered' | 'cancelled';
}

const STATUS_LABELS: Record<SavedOrder['status'], string> = {
  pending: 'Aguardando confirmação',
  confirmed: 'Confirmado',
  preparing: 'Preparando',
  delivered: 'Entregue',
  cancelled: 'Cancelado',
};

const STATUS_COLORS: Record<SavedOrder['status'], string> = {
  pending: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  confirmed: 'bg-blue-100 text-blue-700 border-blue-200',
  preparing: 'bg-orange-100 text-orange-700 border-orange-200',
  delivered: 'bg-green-100 text-green-700 border-green-200',
  cancelled: 'bg-red-100 text-red-700 border-red-200',
};

const STATUS_DOT: Record<SavedOrder['status'], string> = {
  pending: 'bg-yellow-400',
  confirmed: 'bg-blue-400',
  preparing: 'bg-orange-400',
  delivered: 'bg-green-400',
  cancelled: 'bg-red-400',
};

// ─── Helpers localStorage ────────────────────────────────────────────────────
function getSavedOrders(): SavedOrder[] {
  try {
    return JSON.parse(localStorage.getItem('gabs_orders') || '[]');
  } catch { return []; }
}

function formatDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) +
    ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

// ─── Drawer de Histórico ─────────────────────────────────────────────────────
function OrderHistoryDrawer({
  open,
  onClose,
  onTrack,
}: {
  open: boolean;
  onClose: () => void;
  onTrack: (id: string) => void;
}) {
  const { user } = useAuth();
  const [orders, setOrders] = useState<SavedOrder[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;

    const loadOrders = async () => {
      setLoading(true);
      try {
        const local = getSavedOrders();
        let apiOrders: SavedOrder[] = [];

        if (user?.id) {
          const remote = await api.getOrders({ customer_id: user.id });
          apiOrders = remote.map(o => ({
            id: o.id,
            createdAt: o.created_at,
            items: o.items,
            total: o.amount,
            status: (o.status?.toLowerCase().replace('canceled', 'cancelled') || 'pending') as any
          }));
        }

        // Merge and deduplicate by ID
        const combined = [...apiOrders, ...local];
        const unique = combined.filter((v, i, a) => a.findIndex(t => t.id === v.id) === i);
        
        setOrders(unique.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
      } catch (err) {
        setOrders(getSavedOrders());
      } finally {
        setLoading(false);
      }
    };

    loadOrders();
  }, [open, user?.id]);

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] bg-black/50 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Drawer */}
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="fixed bottom-0 left-0 right-0 z-[95] bg-white rounded-t-3xl max-h-[85vh] flex flex-col shadow-2xl"
          >
            {/* Handle */}
            <div className="flex justify-center pt-3 pb-1 flex-shrink-0">
              <div className="w-10 h-1 bg-gray-200 rounded-full" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-pink-100 rounded-xl flex items-center justify-center">
                  <History size={18} className="text-pink-600" />
                </div>
                <div>
                  <h3 className="font-extrabold text-gray-900 text-lg leading-none">Meus Pedidos</h3>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {loading ? 'Carregando...' : `${orders.length} pedido${orders.length !== 1 ? 's' : ''} registrado${orders.length !== 1 ? 's' : ''}`}
                  </p>
                </div>
              </div>
              <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 hover:bg-gray-200 transition-colors">
                <X size={16} className="text-gray-600" />
              </button>
            </div>

            {/* Lista */}
            <div className="overflow-y-auto flex-1 px-4 py-4">
              {loading && orders.length === 0 ? (
                <div className="flex justify-center py-12"><Loader2 className="animate-spin text-pink-500" /></div>
              ) : orders.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <div className="w-16 h-16 bg-pink-50 rounded-2xl flex items-center justify-center mb-4">
                    <Package size={32} className="text-pink-300" />
                  </div>
                  <p className="font-bold text-gray-400 text-base">Nenhum pedido ainda</p>
                  <p className="text-gray-300 text-sm mt-1">Seus pedidos aparecerão aqui</p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {[...orders].reverse().map((order) => (
                    <button
                      key={order.id}
                      onClick={() => onTrack(order.id)}
                      className="w-full text-left bg-gray-50 hover:bg-pink-50 border border-gray-100 hover:border-pink-200 rounded-2xl p-4 transition-all group"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          {/* Status badge */}
                          <div className="flex items-center gap-2 mb-2">
                            <div className={`flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border ${STATUS_COLORS[order.status]}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[order.status]}`} />
                              {STATUS_LABELS[order.status]}
                            </div>
                          </div>

                          {/* Itens resumidos */}
                          <p className="text-sm font-semibold text-gray-800 truncate">
                            {order.items.map(i => `${i.quantity}x ${i.name}`).join(', ')}
                          </p>

                          {/* Data + total */}
                          <div className="flex items-center gap-3 mt-1.5">
                            <span className="text-xs text-gray-400">{formatDate(order.createdAt)}</span>
                            <span className="text-xs font-extrabold text-pink-600">
                              R$ {order.total.toFixed(2).replace('.', ',')}
                            </span>
                          </div>
                        </div>

                        <ChevronRight size={18} className="text-gray-300 group-hover:text-pink-400 transition-colors flex-shrink-0 mt-1" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ─── Profile Drawer ──────────────────────────────────────────────────────────
function ProfileDrawer({
  open,
  onClose,
  onOpenHistory
}: {
  open: boolean;
  onClose: () => void;
  onOpenHistory: () => void;
}) {
  const { user, loyalty, logout } = useAuth();

  if (!user) return null;

  const getFirstLetter = (name: string) => (name ? name.charAt(0).toUpperCase() : 'G');

  // Check birthday
  const today = new Date();
  const todayStr = `${(today.getMonth() + 1).toString().padStart(2, '0')}-${today.getDate().toString().padStart(2, '0')}`;
  let isBirthday = false;
  if (user.birthday) {
    // assuming yyyy-mm-dd format
    isBirthday = user.birthday.endsWith(todayStr);
  }

  const goal = loyalty?.goal || 10;
  const currentOrders = user.total_orders || 0;
  const progressPercent = Math.min(100, Math.round((currentOrders / goal) * 100));
  const remaining = Math.max(0, goal - currentOrders);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] bg-black/50 backdrop-blur-sm shadow-[0_0_15px_rgba(0,0,0,0.5)]"
            onClick={onClose}
          />
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed top-0 bottom-0 left-0 z-[95] w-4/5 max-w-sm bg-white shadow-2xl overflow-y-auto flex flex-col"
          >
            {/* Header / Configuração */}
            <div className="bg-gradient-to-br from-pink-500 to-pink-600 p-6 pt-10 text-white relative flex-shrink-0">
              <button
                onClick={onClose}
                className="absolute top-4 right-4 p-2 bg-white/20 rounded-full hover:bg-white/30 backdrop-blur-sm transition-colors"
              >
                <X size={20} className="text-white" />
              </button>

              <div className="flex items-center gap-4 mt-2">
                {user.photo_url ? (
                  <img src={user.photo_url} alt="Perfil" className="w-16 h-16 rounded-2xl border-2 border-white/50 object-cover shadow-lg bg-pink-400" />
                ) : (
                  <div className="w-16 h-16 rounded-2xl border-2 border-white/50 shadow-lg bg-pink-400 flex items-center justify-center text-2xl font-extrabold flex-shrink-0">
                    {getFirstLetter(user.name)}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <h3 className="font-extrabold text-xl leading-tight truncate">{user.name.split(' ')[0]}</h3>
                  <p className="text-pink-100 text-xs truncate">{user.email || user.phone}</p>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="p-5 flex-1 flex flex-col gap-6">

              {/* Aniversário */}
              {isBirthday && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-2xl p-4 flex items-start gap-3 shadow-sm">
                  <div className="bg-yellow-100 p-2 rounded-xl text-yellow-600">
                    <PartyPopper size={20} />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-yellow-800 text-sm">Feliz Aniversário! 🎉</h4>
                    <p className="text-xs text-yellow-700 mt-0.5 leading-snug">
                      Que seu dia seja doce! Confira seus brindes especiais.
                    </p>
                  </div>
                </div>
              )}

              {/* Fidelidade */}
              <div className="bg-white border text-center border-gray-100 shadow-[0_4px_20px_-4px_rgba(236,72,153,0.1)] rounded-3xl p-5 relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-32 h-32 bg-pink-50 rounded-full blur-3xl -mr-10 -mt-10 pointer-events-none transition-transform group-hover:scale-110" />

                <h4 className="font-extrabold text-gray-800 flex items-center justify-center gap-2 mb-4">
                  <Gift size={18} className="text-pink-500" />
                  Clube Gab's Fidelidade
                </h4>

                <div className="mb-2">
                  <div className="flex justify-between items-end mb-2">
                    <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Progresso</span>
                    <span className="text-sm font-extrabold text-pink-600">{currentOrders} / {goal}</span>
                  </div>
                  <div className="h-3 w-full bg-gray-100 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${progressPercent}%` }}
                      transition={{ duration: 1, delay: 0.2 }}
                      className="h-full bg-gradient-to-r from-pink-400 to-pink-500 rounded-full relative"
                    >
                      {progressPercent >= 100 && (
                        <div className="absolute inset-0 bg-white/30 animate-pulse" />
                      )}
                    </motion.div>
                  </div>
                </div>

                {progressPercent >= 100 ? (
                  <p className="text-sm text-green-600 font-extrabold mt-3 p-2 bg-green-50 rounded-xl border border-green-100">
                    ✨ Parabéns! Você já pode resgatar: {loyalty?.gift_desc}
                  </p>
                ) : (
                  <p className="text-xs text-gray-500 font-medium mt-3 leading-snug">
                    Faltam só <strong className="text-pink-500">{remaining} pedidos</strong> para ganhar: <br /><span className="italic opacity-80">{loyalty?.gift_desc}</span>
                  </p>
                )}
              </div>

              {/* Ações */}
              <div className="flex flex-col gap-2">
                <button
                  onClick={() => { onClose(); onOpenHistory(); }}
                  className="flex items-center gap-3 p-4 bg-gray-50 hover:bg-pink-50 border border-gray-100 hover:border-pink-200 rounded-2xl transition-colors text-left"
                >
                  <div className="bg-white p-2 text-pink-500 shadow-sm rounded-xl">
                    <History size={18} />
                  </div>
                  <div className="flex-1">
                    <h5 className="font-bold text-gray-800 text-sm">Meus Pedidos</h5>
                    <p className="text-xs text-gray-400 mt-0.5">Acompanhe seu histórico</p>
                  </div>
                  <ChevronRight size={16} className="text-gray-300" />
                </button>
              </div>
            </div>

            {/* Footer / Logout */}
            <div className="p-5 border-t border-gray-100 flex-shrink-0">
              <button
                onClick={() => { logout(); onClose(); }}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-red-500 hover:bg-red-50 font-bold transition-colors text-sm"
              >
                <LogOut size={16} /> Sair da conta
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ─── Banner de Pedido Ativo ───────────────────────────────────────────────────
function ActiveOrderBanner({ orderId, onClick }: { orderId: string; onClick: () => void }) {
  const orders = getSavedOrders();
  const order = orders.find(o => o.id === orderId);
  if (!order || order.status === 'delivered' || order.status === 'cancelled') return null;

  return (
    <motion.button
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      onClick={onClick}
      className="w-full bg-gradient-to-r from-pink-500 to-pink-600 text-white px-5 py-3.5 flex items-center justify-between gap-3 hover:from-pink-600 hover:to-pink-700 transition-all"
    >
      <div className="flex items-center gap-3">
        {/* Pulsing dot */}
        <div className="relative flex-shrink-0">
          <div className="w-2.5 h-2.5 bg-white rounded-full" />
          <div className="absolute inset-0 bg-white rounded-full animate-ping opacity-60" />
        </div>
        <div className="text-left">
          <p className="text-xs font-semibold opacity-80 leading-none mb-0.5">Pedido em andamento</p>
          <p className="text-sm font-extrabold leading-none">
            {STATUS_LABELS[order.status]} · R$ {order.total.toFixed(2).replace('.', ',')}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 bg-white/20 px-3 py-1.5 rounded-full flex-shrink-0">
        <span className="text-xs font-bold">Acompanhar</span>
        <ChevronRight size={14} />
      </div>
    </motion.button>
  );
}

// ─── Modal de Detalhe do Produto ─────────────────────────────────────────────
function ProductDetailModal({ product, onClose, onAdd, quantity, onUpdateQty, storeOpen, outOfStock }: {
  product: SelectedProduct;
  onClose: () => void;
  onAdd: () => void;
  quantity: number;
  onUpdateQty: (qty: number) => void;
  storeOpen: boolean;
  outOfStock: boolean;
}) {
  const canInteract = storeOpen && !outOfStock;
  const imgSrc = product.image_url ? api.getImageUrl(product.image_url) : '/images/01.jpg';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-end md:items-center justify-center"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 26, stiffness: 280 }}
        className="bg-white w-full md:max-w-lg rounded-t-3xl md:rounded-3xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative w-full h-64 bg-pink-100 flex-shrink-0">
          <img src={imgSrc} alt={product.name} className="w-full h-full object-cover"
            onError={(e) => {
              const t = e.target as HTMLImageElement;
              if (t.src.endsWith('.png')) t.src = t.src.replace('.png', '.jpg');
              else t.onerror = null;
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
          <button onClick={onClose} className="absolute top-4 right-4 bg-white/90 backdrop-blur-sm rounded-full p-2 shadow-lg">
            <X size={20} className="text-gray-700" />
          </button>
          {product.highlight === 1 && (
            <div className="absolute top-4 left-4 bg-yellow-400 text-gray-900 text-xs px-3 py-1 rounded-full font-extrabold flex items-center gap-1 shadow">
              <Star size={11} fill="currentColor" /> Destaque
            </div>
          )}
          <div className="absolute bottom-0 left-0 right-0 p-5">
            <p className="text-white/70 text-sm font-semibold">{product.categoryTitle}</p>
            <h2 className="text-white text-2xl font-extrabold drop-shadow">{product.name}</h2>
          </div>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          <div className="flex justify-between items-center mb-5">
            <p className="text-gray-400 text-sm">Preço unitário</p>
            <div className="text-2xl font-extrabold text-pink-600">
              R$ {product.price.toFixed(2).replace('.', ',')}
            </div>
          </div>

          {product.description && (
            <p className="text-gray-500 text-sm leading-relaxed mb-5 p-4 bg-pink-50 rounded-2xl border border-pink-100">
              {product.description}
            </p>
          )}

          {product.ingredients && product.ingredients.length > 0 && (
            <div className="mb-6">
              <div className="flex items-center gap-2 mb-3">
                <Info size={15} className="text-pink-400" />
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Ingredientes</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {product.ingredients.map((ing, i) => (
                  <span key={i} className="bg-pink-50 text-pink-700 text-xs font-semibold px-3 py-1.5 rounded-full border border-pink-100">
                    {ing}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            {[
              { emoji: '🥛', label: 'Leite Condensado Premium' },
              { emoji: '🍓', label: 'Frutas Naturais' },
              { emoji: '❄️', label: 'Zero Cristais de Gelo' },
            ].map((b) => (
              <div key={b.label} className="bg-gray-50 rounded-2xl p-3 text-center border border-gray-100">
                <div className="text-2xl mb-1">{b.emoji}</div>
                <p className="text-[0.65rem] text-gray-500 font-semibold leading-tight">{b.label}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 border-t border-gray-100 flex-shrink-0 bg-white">
          {!storeOpen && (
            <div className="text-center mb-3">
              <span className="text-xs font-bold text-red-500 bg-red-50 px-3 py-1 rounded-full border border-red-100">
                Loja Fechada — Não é possível adicionar
              </span>
            </div>
          )}
          {outOfStock && (
            <div className="text-center mb-3">
              <span className="text-xs font-bold text-red-500 bg-red-50 px-3 py-1 rounded-full border border-red-100">
                😢 Produto esgotado no momento
              </span>
            </div>
          )}
          {quantity === 0 ? (
            <button onClick={onAdd} disabled={!canInteract}
              className={`w-full py-4 rounded-2xl font-extrabold text-lg flex items-center justify-center gap-2 transition-colors ${canInteract ? 'bg-pink-500 text-white shadow-lg shadow-pink-200 hover:bg-pink-600' : 'bg-gray-200 text-gray-500 cursor-not-allowed'}`}>
              <Plus size={20} /> Adicionar ao Pedido
            </button>
          ) : (
            <div className="flex items-center justify-between">
              <div className={`flex items-center bg-gray-50 rounded-2xl border border-gray-200 overflow-hidden ${!storeOpen && 'opacity-50 pointer-events-none'}`}>
                <button onClick={() => onUpdateQty(quantity - 1)} className="w-12 h-12 flex items-center justify-center text-red-500 hover:bg-red-50 transition-colors">
                  <Minus size={20} />
                </button>
                <span className="w-10 text-center text-xl font-extrabold text-gray-800">{quantity}</span>
                <button onClick={() => onUpdateQty(quantity + 1)} className="w-12 h-12 flex items-center justify-center text-pink-500 hover:bg-pink-50 transition-colors">
                  <Plus size={20} />
                </button>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-400">Subtotal</p>
                <p className="text-xl font-extrabold text-pink-600">
                  R$ {(product.price * quantity).toFixed(2).replace('.', ',')}
                </p>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

// ─── Home ────────────────────────────────────────────────────────────────────
export default function Home() {
  const [catalog, setCatalog] = useState<Category[]>([]);
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [selectedProduct, setSelectedProduct] = useState<SelectedProduct | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [storeOpen, setStoreOpen] = useState(true);
  const [loading, setLoading] = useState(true);
  const { isAvailable, checkNow } = useStockPolling();
  const { cart, addToCart, updateQuantity, totalItems, totalPrice } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const lastOrderId = localStorage.getItem('gabs_last_order');
  const savedOrders = getSavedOrders();

  const handleAddToCart = async (product: Product, categoryPrice: number) => {
    if (!storeOpen) {
      alert('A loja está fechada no momento.');
      return;
    }
    const ok = await checkNow(product.id, 1);
    if (!ok) {
      alert('Produto esgotado! O estoque acabou agora mesmo. 😢');
      return;
    }
    addToCart({ ...product, price: categoryPrice });
  };

  // UX-02: Unified loading using Promise.all
  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.getCatalog(),
      api.getSettings().catch(() => ({}))
    ]).then(([catData, sData]: [Category[], any]) => {
      // Setup catalog
      const mappedData = catData.map((cat) => ({
        ...cat,
        items: (cat.items || []).map((item) => ({ ...item, price: cat.price })),
      }));
      setCatalog(mappedData);
      setExpandedCategories(new Set(mappedData.map((c) => c.id)));

      // Setup settings
      if (sData?.store_open !== undefined) {
        setStoreOpen(String(sData.store_open) !== '0');
      }
    }).finally(() => setLoading(false));
  }, []);

  const getQuantity = (id: string) => cart.find((i) => i.id === id)?.quantity || 0;

  const toggleCategory = (id: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  return (
    <div className="min-h-screen pb-36">

      <style>{`
        .gabs-swiper { width: 100%; padding: 24px 0 56px !important; }
        .gabs-swiper .swiper-slide {
          width: 230px !important; height: 290px !important;
          border-radius: 20px; overflow: hidden; border: 3px solid white;
          box-shadow: 0 10px 30px rgba(0,0,0,0.15);
          transition: filter 0.4s ease; filter: blur(3px) brightness(0.65);
          animation: none;
        }
        .gabs-swiper .swiper-slide-active {
          filter: blur(0px) brightness(1) !important;
          box-shadow: 0 20px 52px rgba(236,72,153,0.35) !important;
          animation: floatSlide 3.2s ease-in-out infinite !important;
        }
        .gabs-swiper .swiper-slide img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .gabs-swiper .swiper-pagination-bullet { background: #ec4899; opacity: 0.3; }
        .gabs-swiper .swiper-pagination-bullet-active { background: #ec4899; opacity: 1; transform: scale(1.35); }
        .gabs-swiper .swiper-slide-shadow-left,
        .gabs-swiper .swiper-slide-shadow-right { border-radius: 20px; }
        @keyframes floatSlide {
          0%, 100% { transform: translateY(0px); }
          50%       { transform: translateY(-10px); }
        }
        @keyframes floatCard {
          0%, 100% { transform: translateY(0px); }
          50%       { transform: translateY(-5px); }
        }
        .product-card-float:hover { animation: floatCard 2.4s ease-in-out infinite; }
      `}</style>
      {/* ── Header — semi-transparente com backdrop  ── */}
      <header className="bg-white/80 backdrop-blur-md pt-8 pb-6 text-center border-b border-pink-200/60 shadow-sm flex flex-col items-center relative gap-2">
        {/* Botão de Perfil (Esquerda) - Só aparece logado */}
        {user ? (
          <button
            onClick={() => setProfileOpen(true)}
            className="absolute top-5 left-4 flex flex-col items-center justify-center w-11 h-11 bg-white hover:bg-pink-50 border border-pink-100 rounded-2xl transition-colors shadow-sm text-pink-500"
          >
            <Menu size={22} />
          </button>
        ) : (
          <button
            onClick={() => setAuthModalOpen(true)}
            className="absolute top-5 left-4 flex flex-col items-center justify-center w-11 h-11 bg-white hover:bg-pink-50 border border-pink-100 rounded-2xl transition-colors shadow-sm text-pink-500 group"
          >
            <User size={22} className="group-hover:scale-110 transition-transform" />
          </button>
        )}

        {/* Botão histórico — Aparece apenas se NÃO estiver logado */}
        {!user && (
          <button
            onClick={() => setHistoryOpen(true)}
            className="absolute top-5 right-4 flex flex-col items-center gap-1 group"
          >
            <div className="relative w-11 h-11 bg-pink-50 hover:bg-pink-100 border border-pink-200 rounded-2xl flex items-center justify-center transition-colors shadow-sm">
              <History size={20} className="text-pink-500" />
              {savedOrders.length > 0 && (
                <div className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-pink-500 text-white text-[0.6rem] font-extrabold rounded-full flex items-center justify-center shadow">
                  {savedOrders.length > 9 ? '9+' : savedOrders.length}
                </div>
              )}
            </div>
            <span className="text-[0.6rem] text-pink-400 font-bold leading-none">Meus Pedidos</span>
          </button>
        )}
        <img
          src="/images/logo.png"
          alt="Gab's Dindins"
          className="h-24 w-auto object-contain drop-shadow-md mb-2"
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
        />
        <p className="text-sm text-gray-500 font-medium mt-1">A cremosidade que você merece!</p>
      </header>

      {/* ── Banner pedido ativo — logo abaixo do header, bem visível ── */}
      {lastOrderId && (
        <ActiveOrderBanner
          orderId={lastOrderId}
          onClick={() => navigate(`/order/${lastOrderId}`)}
        />
      )}

      {/* ── Carrossel ── */}
      <section className="py-8 bg-white mb-2 overflow-hidden">
        <Swiper
          effect="coverflow" grabCursor centeredSlides slidesPerView="auto"
          initialSlide={1}
          coverflowEffect={{ rotate: 30, stretch: 0, depth: 200, modifier: 1, slideShadows: true }}
          pagination={{ clickable: true }}
          modules={[EffectCoverflow, Pagination]}
          className="gabs-swiper"
        >
          {Array.from({ length: GALLERY_COUNT }, (_, i) => i + 1).map((num) => (
            <SwiperSlide key={num}>
              <img
                src={`/images/${formatImageName(num)}.png`}
                alt={`Sabor ${num}`}
                onError={(e) => {
                  const t = e.target as HTMLImageElement;
                  if (t.src.endsWith('.png')) t.src = t.src.replace('.png', '.jpg');
                  else t.onerror = null;
                }}
                loading="lazy"
              />
            </SwiperSlide>
          ))}
        </Swiper>
      </section>

      {/* ── Menu ── */}
      <main className="max-w-2xl mx-auto px-4 mt-6">
        <h2 className="text-2xl font-bold text-center text-pink-600 mb-8 uppercase tracking-widest relative after:content-[''] after:block after:w-16 after:h-1 after:bg-yellow-400 after:mx-auto after:mt-2 after:rounded-full">
          Faça seu Pedido
        </h2>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-16">
            <div className="animate-spin w-10 h-10 border-4 border-pink-500 border-t-transparent rounded-full mb-4" />
            <p className="text-pink-600 font-bold animate-pulse">Carregando doces delícias...</p>
          </div>
        ) : catalog.map((category) => {
          const isExpanded = expandedCategories.has(category.id);
          return (
            <motion.div key={category.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
              className="mb-6 bg-white rounded-3xl shadow-sm border border-pink-100 overflow-hidden">

              <button onClick={() => toggleCategory(category.id)}
                className="w-full flex items-center justify-between p-5 hover:bg-pink-50/60 transition-colors text-left">
                <div>
                  <h3 className="text-lg font-extrabold text-gray-800">{category.title}</h3>
                  {category.description && <p className="text-xs text-gray-400 mt-0.5">{category.description}</p>}
                </div>
                <div className="flex items-center gap-3 ml-3 flex-shrink-0">
                  <span className="font-extrabold text-pink-600 text-base bg-pink-50 px-3 py-1 rounded-xl border border-pink-100 whitespace-nowrap">
                    R$ {category.price.toFixed(2).replace('.', ',')}
                  </span>
                  {isExpanded ? <ChevronUp size={18} className="text-pink-400" /> : <ChevronDown size={18} className="text-pink-400" />}
                </div>
              </button>

              <AnimatePresence initial={false}>
                {isExpanded && (
                  <motion.div key="content"
                    initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }}
                    className="overflow-hidden">
                    <div className="px-4 pb-5 grid grid-cols-2 gap-3">
                      {category.items.map((product) => {
                        const qty = getQuantity(product.id);
                        const available = isAvailable(product.id);
                        const canAdd = storeOpen && available;
                        const imgSrc = product.image_url ? api.getImageUrl(product.image_url) : '/images/01.jpg';

                        return (
                          <div key={product.id}
                            className="product-card-float bg-[#fdf2f8] rounded-2xl overflow-hidden border border-pink-100 flex flex-col cursor-pointer group transition-shadow hover:shadow-md hover:shadow-pink-100"
                            onClick={() => setSelectedProduct({
                              ...product, price: category.price,
                              categoryTitle: category.title,
                              ingredients: category.ingredients,
                            })}
                          >
                            <div className="relative w-full h-44 bg-pink-100 overflow-hidden flex-shrink-0">
                              <img src={imgSrc} alt={product.name}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                onError={(e) => {
                                  const t = e.target as HTMLImageElement;
                                  if (t.src.endsWith('.png')) t.src = t.src.replace('.png', '.jpg');
                                  else t.onerror = null;
                                }}
                                loading="lazy"
                              />
                              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors flex items-center justify-center">
                                <span className="text-white text-[0.7rem] font-bold opacity-0 group-hover:opacity-100 transition-opacity bg-black/40 px-3 py-1 rounded-full">
                                  Ver detalhes
                                </span>
                              </div>
                              {product.highlight === 1 && (
                                <div className="absolute top-2 left-2 bg-yellow-400 text-gray-900 text-[0.6rem] px-2 py-0.5 rounded-md font-extrabold flex items-center gap-1 shadow">
                                  <Star size={9} fill="currentColor" /> Top
                                </div>
                              )}
                            </div>
                            <div className="p-3 flex flex-col flex-1">
                              <p className="font-bold text-gray-800 text-sm leading-tight mb-3 flex-1">{product.name}</p>
                              <div onClick={(e) => e.stopPropagation()}>
                                {qty === 0 ? (
                                  <button onClick={() => handleAddToCart(product, category.price)}
                                    disabled={!canAdd}
                                    className={`w-full py-2 rounded-xl font-bold text-sm flex items-center justify-center gap-1 shadow-sm transition-colors ${
                                      canAdd
                                        ? 'bg-pink-500 text-white hover:bg-pink-600'
                                        : available
                                          ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                                          : 'bg-red-100 text-red-400 cursor-not-allowed'
                                    }`}>
                                    {available ? <><Plus size={14} /> Adicionar</> : 'Esgotado'}
                                  </button>
                                ) : (
                                  <div className={`flex items-center justify-between bg-white rounded-xl border border-pink-100 shadow-sm overflow-hidden ${!storeOpen && 'opacity-50 pointer-events-none'}`}>
                                    <button onClick={() => updateQuantity(product.id, qty - 1)}
                                      className="flex-1 h-9 flex items-center justify-center text-red-500 hover:bg-red-50 transition-colors">
                                      <Minus size={15} />
                                    </button>
                                    <span className="font-extrabold text-gray-800 text-sm w-8 text-center">{qty}</span>
                                    <button onClick={() => updateQuantity(product.id, qty + 1)}
                                      className="flex-1 h-9 flex items-center justify-center text-pink-500 hover:bg-pink-50 transition-colors">
                                      <Plus size={15} />
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </main>

      {/* ── Diferenciais ── */}
      <section className="py-12 px-4 bg-gradient-to-b from-white to-pink-50 mt-4">
        <h2 className="text-2xl font-bold text-center text-pink-600 mb-8 uppercase tracking-widest relative after:content-[''] after:block after:w-16 after:h-1 after:bg-yellow-400 after:mx-auto after:mt-2 after:rounded-full">
          Por que nos escolher?
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-4xl mx-auto">
          {[
            { icon: <Heart size={36} />, title: 'Ingredientes Nobres', desc: 'Usamos apenas leite condensado de primeira e frutas frescas.' },
            { icon: <Thermometer size={36} />, title: 'Ultra Cremoso', desc: 'Nossa técnica garante zero cristais de gelo e cremosidade absoluta.' },
            { icon: <Bike size={36} />, title: 'Entrega Rápida', desc: 'Levamos a doçura até você com rapidez e cuidado.' },
          ].map((f) => (
            <div key={f.title} className="text-center p-8 bg-white rounded-3xl shadow-sm border border-pink-100">
              <div className="text-pink-500 mb-4 flex justify-center">{f.icon}</div>
              <h3 className="text-lg font-bold text-gray-800 mb-2">{f.title}</h3>
              <p className="text-gray-500 text-sm">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Carrinho flutuante ── */}
      <AnimatePresence>
        {totalItems > 0 && (
          <motion.footer
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            className="fixed bottom-0 left-0 w-full bg-white p-4 md:px-8 flex flex-col z-50 shadow-[0_-4px_20px_rgba(232,63,111,0.15)] border-t-2 border-pink-500"
          >
            {!storeOpen && (
              <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-2.5 text-red-700 font-bold text-sm mb-3 text-center">
                🚫 A loja está fechada no momento. Volte mais tarde!
              </div>
            )}
            <div className="flex justify-between items-center">
              <div className="flex flex-col">
                <span className="text-xs text-gray-400 font-medium">Total sem taxa</span>
                <span className="text-2xl text-gray-900 font-extrabold leading-tight">
                  R$ {totalPrice.toFixed(2).replace('.', ',')}
                </span>
                <span className="text-sm text-pink-600 font-semibold">
                  {totalItems} {totalItems === 1 ? 'item selecionado' : 'itens selecionados'}
                </span>
              </div>
              <button
                onClick={() => storeOpen && navigate('/checkout')}
                disabled={!storeOpen || cart.length === 0}
                className={`px-7 py-3.5 rounded-full font-extrabold text-lg flex items-center gap-2 shadow-md transition-all ${storeOpen && cart.length > 0
                  ? 'bg-yellow-400 text-gray-900 hover:scale-95'
                  : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                  }`}
              >
                <ShoppingCart size={20} /> Avançar
              </button>
            </div>
          </motion.footer>
        )}
      </AnimatePresence>

      {/* ── Modal Produto ── */}
      <AnimatePresence>
        {selectedProduct && (
          <ProductDetailModal
            product={selectedProduct}
            onClose={() => setSelectedProduct(null)}
            onAdd={() => handleAddToCart(selectedProduct, selectedProduct.price)}
            quantity={getQuantity(selectedProduct.id)}
            onUpdateQty={(qty) => updateQuantity(selectedProduct.id, qty)}
            storeOpen={storeOpen}
            outOfStock={!isAvailable(selectedProduct.id)}
          />
        )}
      </AnimatePresence>

      {/* ── Drawer Histórico ── */}
      <OrderHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        onTrack={(id) => { setHistoryOpen(false); navigate(`/order/${id}`); }}
      />

      {/* ── Drawer de Perfil ── */}
      <ProfileDrawer
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        onOpenHistory={() => setHistoryOpen(true)}
      />

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}