import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { ShoppingBag, Users, DollarSign, Package, ChevronLeft, Menu } from 'lucide-react';

import PedidosPage from '../components/admin/PedidosPage';
import ClientesTab from '../components/admin/ClientesTab';
import FinanceiroPage from '../components/admin/FinanceiroPage';
import LojaPage from '../components/admin/LojaPage';

const TABS = [
  { id: 'pedidos', label: 'Pedidos', icon: ShoppingBag, badge: true },
  { id: 'clientes', label: 'Clientes', icon: Users },
  { id: 'financeiro', label: 'Financeiro', icon: DollarSign },
  { id: 'loja', label: 'Loja', icon: Package },
];

// Todas as páginas ficam SEMPRE montadas — só o CSS muda (display).
// Isso garante que nenhum estado local seja perdido ao trocar de aba.
const PAGES: { id: string; element: JSX.Element }[] = [
  { id: 'pedidos', element: <PedidosPage /> },
  { id: 'clientes', element: <ClientesTab /> },
  { id: 'financeiro', element: <FinanceiroPage /> },
  { id: 'loja', element: <LojaPage /> },
];

export default function Admin() {
  const [active, setActive] = useState('pedidos');
  const [collapsed, setCollapsed] = useState(false);
  const [newCount, setNewCount] = useState(0);

  useEffect(() => {
    const tick = async () => {
      try {
        const { api } = await import('../services/api');
        const today = new Date().toISOString().slice(0, 10);
        const data = await api.getOrders({ date: today });
        setNewCount((data || []).filter((o: any) => o.status === 'CREATED').length);
      } catch { /* silent */ }
    };
    tick();
    const t = setInterval(() => { if (document.visibilityState === 'visible') tick(); }, 20000);
    return () => clearInterval(t);
  }, []);

  const currentTab = TABS.find(t => t.id === active)!;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col md:flex-row">
      {/* Mobile header */}
      <header className="md:hidden bg-white px-4 py-3 flex items-center justify-between border-b border-gray-100 sticky top-0 z-20 shadow-sm">
        <div>
          <h1 className="text-base font-black text-pink-600">Gab's Doces</h1>
          <p className="text-[11px] text-gray-400">{currentTab.label}</p>
        </div>
        {newCount > 0 && (
          <button
            onClick={() => setActive('pedidos')}
            className="flex items-center gap-1.5 bg-red-500 text-white px-3 py-1.5 rounded-full text-xs font-black animate-pulse"
          >
            <ShoppingBag size={12} /> {newCount} novo{newCount > 1 ? 's' : ''}
          </button>
        )}
      </header>

      {/* Desktop sidebar */}
      <aside className={`hidden md:flex flex-col shrink-0 sticky top-0 h-screen bg-white border-r border-gray-100 shadow-sm transition-all duration-300 ${collapsed ? 'w-16' : 'w-52'}`}>
        <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between'} p-4 border-b border-gray-100`}>
          {!collapsed && (
            <div>
              <h1 className="text-base font-black text-pink-600">Gab's Doces</h1>
              <p className="text-[10px] text-gray-400">Painel admin</p>
            </div>
          )}
          <button onClick={() => setCollapsed(!collapsed)} className="p-2 rounded-lg hover:bg-gray-100 text-gray-400 shrink-0">
            {collapsed ? <Menu size={17} /> : <ChevronLeft size={17} />}
          </button>
        </div>
        <nav className="flex-1 p-2 space-y-0.5">
          {TABS.map(tab => {
            const Icon = tab.icon;
            const isActive = active === tab.id;
            const showBadge = tab.badge && newCount > 0;
            return (
              <button
                key={tab.id}
                onClick={() => setActive(tab.id)}
                title={tab.label}
                className={`w-full flex items-center px-3 py-2.5 rounded-xl font-bold text-sm transition-all ${collapsed ? 'justify-center' : 'gap-3'} ${isActive ? 'bg-pink-50 text-pink-600' : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'}`}
              >
                <div className="relative shrink-0">
                  <Icon size={18} />
                  {showBadge && (
                    <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-red-500 rounded-full text-[8px] text-white font-black flex items-center justify-center">
                      {newCount > 9 ? '9+' : newCount}
                    </span>
                  )}
                </div>
                {!collapsed && (
                  <>
                    <span className="truncate flex-1 text-left">{tab.label}</span>
                    {isActive && <span className="w-1.5 h-1.5 bg-pink-500 rounded-full shrink-0" />}
                  </>
                )}
              </button>
            );
          })}
        </nav>
        {!collapsed && (
          <div className="p-3 border-t border-gray-100">
            <div className="bg-gradient-to-r from-pink-500 to-rose-400 rounded-xl p-3 text-white">
              <p className="text-xs font-bold">Gab's Doces 🍬</p>
              <p className="text-[10px] opacity-70 mt-0.5">Gestão completa</p>
            </div>
          </div>
        )}
      </aside>

      {/* Main content — todas as páginas montadas, só a ativa é visível */}
      <main className="flex-1 min-w-0 overflow-x-hidden">
        <div className="p-4 md:p-8 w-full max-w-7xl mx-auto pb-28 md:pb-8">
          {PAGES.map(({ id, element }) => (
            <div
              key={id}
              // "hidden" remove do fluxo e da renderização visual, mas o
              // componente React continua montado → estado preservado.
              className={id === active ? 'block' : 'hidden'}
            >
              {/*
                Fade suave apenas na primeira exibição de cada aba.
                Como o componente nunca desmonta, a animação roda só
                na montagem inicial — sem piscar ao voltar para a aba.
              */}
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.12 }}
              >
                {element}
              </motion.div>
            </div>
          ))}
        </div>
      </main>

      {/* Mobile bottom nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-20 bg-white border-t border-gray-100 shadow-[0_-2px_12px_rgba(0,0,0,0.07)]">
        <div className="flex" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
          {TABS.map(tab => {
            const Icon = tab.icon;
            const isActive = active === tab.id;
            const showBadge = tab.badge && newCount > 0;
            return (
              <button
                key={tab.id}
                onClick={() => setActive(tab.id)}
                className={`flex-1 flex flex-col items-center justify-center py-2.5 gap-0.5 relative transition-colors ${isActive ? 'text-pink-600' : 'text-gray-400'}`}
              >
                {isActive && <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-pink-500 rounded-full" />}
                <div className="relative">
                  <Icon size={20} />
                  {showBadge && (
                    <span className="absolute -top-1 -right-2 w-4 h-4 bg-red-500 rounded-full text-[8px] text-white font-black flex items-center justify-center">
                      {newCount > 9 ? '9+' : newCount}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-bold">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}