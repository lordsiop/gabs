/**
 * FinanceiroPage — unifica Resumo + Caixa + Despesas
 * Despesas e lançamentos do caixa são carregados UMA VEZ e compartilhados.
 */
import React, { useEffect, useState, useRef, useCallback } from 'react';
import { api } from '../../services/api';
import {
    DollarSign, TrendingUp, TrendingDown, ShoppingBag,
    BarChart2, CreditCard, Receipt, Plus, X,
    CheckCircle, AlertTriangle, Calendar, RefreshCw,
    ChevronLeft, ChevronRight, Package, Loader2,
} from 'lucide-react';

// ─── Types / constants ────────────────────────────────────────────────────────

type View = 'resumo' | 'caixa' | 'despesas';

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const PAY_COLORS: Record<string, string> = {
    'PIX': '#ec4899', 'Dinheiro': '#22c55e', 'Cartão de Crédito': '#8b5cf6',
    'Cartão de Débito': '#3b82f6', 'Transferência': '#f59e0b', 'Outros': '#94a3b8',
};
const EXPENSE_ORDER = ['Matéria Prima', 'Embalagens', 'Adesivos', 'Gasolina', 'Entregador', 'Funcionários', 'Receita Federal', 'Marketing', 'Revendas', 'Despesas Fixas', 'Gasto Extra', 'Outras'];

const fmt = (v: number) => (v || 0).toFixed(2).replace('.', ',');
const pad = (n: number) => String(n).padStart(2, '0');
const daysInMonth = (y: number, m: number) => new Date(y, m, 0).getDate();

function detectPlatform(desc: string, cat: string) {
    const d = (desc || '').toLowerCase();
    if (d.includes('ifood')) return 'iFood';
    if (d.includes('aiqfome') || d.includes('aiq ')) return 'AiqFome';
    if (d.includes('vokere')) return 'Vokere';
    if (cat !== 'vendas') return 'Extras';
    return 'Vendas Diretas';
}
function detectExpenseCat(desc: string) {
    const d = (desc || '').toLowerCase();
    if (d.includes('funcionario') || d.includes('salario') || d.includes('colaborador')) return 'Funcionários';
    if (d.includes('gasolina') || d.includes('combustivel')) return 'Gasolina';
    if (d.includes('entregador') || d.includes('motoboy')) return 'Entregador';
    if (d.includes('marketing') || d.includes('trafego')) return 'Marketing';
    if (d.includes('receita federal') || d.includes('imposto') || d.includes('mei')) return 'Receita Federal';
    if (d.includes('revenda')) return 'Revendas';
    if (d.includes('embalagem') || d.includes('saquinho')) return 'Embalagens';
    if (d.includes('ingrediente') || d.includes('materia')) return 'Matéria Prima';
    if (d.includes('adesivo') || d.includes('etiqueta')) return 'Adesivos';
    return 'Outras';
}
const CAT_TO_EXPENSE: Record<string, string> = {
    ingredientes: 'Matéria Prima', embalagens: 'Embalagens', marketing: 'Marketing',
    transporte: 'Gasolina', outros: 'Gasto Extra', despesas: 'Despesas Fixas',
};
const REVENUE_META: Record<string, { icon: string; color: string; bg: string }> = {
    'Vendas Diretas': { icon: '🛒', color: 'text-green-700', bg: 'bg-green-50' },
    'iFood': { icon: '🍕', color: 'text-red-600', bg: 'bg-red-50' },
    'AiqFome': { icon: '🍔', color: 'text-orange-600', bg: 'bg-orange-50' },
    'Vokere': { icon: '📱', color: 'text-blue-600', bg: 'bg-blue-50' },
    'Extras': { icon: '✨', color: 'text-purple-600', bg: 'bg-purple-50' },
};

async function fetchAllDays<T>(year: number, month: number, fetcher: (d: string) => Promise<T[]>): Promise<T[]> {
    const days = daysInMonth(year, month);
    const dates = Array.from({ length: days }, (_, i) => `${year}-${pad(month)}-${pad(i + 1)}`);
    const all: T[] = [];
    for (let i = 0; i < dates.length; i += 8) {
        const batch = dates.slice(i, i + 8);
        const results = await Promise.all(batch.map(d => fetcher(d).catch(() => [] as T[])));
        results.forEach(r => all.push(...(r || [])));
    }
    return all;
}

// ─── View: Resumo ─────────────────────────────────────────────────────────────

function ViewResumo({ year, month, cashEntries, orders, expenses, daily, summary, loading, loadingPhase }: {
    year: number; month: number;
    cashEntries: any[]; orders: any[]; expenses: any[];
    daily: any[]; summary: any; loading: boolean; loadingPhase: string;
}) {
    const chartRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        if (!daily.length || !chartRef.current) return;
        const canvas = chartRef.current;
        const ctx = canvas.getContext('2d'); if (!ctx) return;
        const dpr = window.devicePixelRatio || 1;
        const cw = canvas.offsetWidth, ch = 180;
        canvas.width = cw * dpr; canvas.height = ch * dpr;
        canvas.style.height = `${ch}px`;
        ctx.scale(dpr, dpr); ctx.clearRect(0, 0, cw, ch);
        const maxVal = Math.max(...daily.map(d => Math.max(d.in || 0, d.out || 0)), 1);
        const gap = (cw - 40) / daily.length; const barW = Math.min(28, gap * 0.7);
        daily.forEach((d, i) => {
            const cx = 20 + i * gap + gap / 2, base = ch - 24;
            const inH = ((d.in || 0) / maxVal) * (ch - 40), outH = ((d.out || 0) / maxVal) * (ch - 40);
            ctx.fillStyle = '#34d399'; ctx.beginPath(); ctx.roundRect(cx - barW / 2, base - inH, barW * 0.48, inH, [3, 3, 0, 0]); ctx.fill();
            ctx.fillStyle = '#fb7185'; ctx.beginPath(); ctx.roundRect(cx - barW / 2 + barW * 0.52, base - outH, barW * 0.48, outH, [3, 3, 0, 0]); ctx.fill();
            const step = daily.length <= 10 ? 1 : daily.length <= 20 ? 2 : 3;
            if (i % step === 0) { ctx.fillStyle = '#9ca3af'; ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.fillText(d.date?.slice(8) || '', cx, ch - 6); }
        });
    }, [daily]);

    const inEntries = cashEntries.filter(e => e.type === 'IN');
    const outEntries = cashEntries.filter(e => e.type === 'OUT');
    const delivered = orders.filter(o => o.status?.toUpperCase() === 'DELIVERED');

    // Receita dos pedidos entregues no mês — SEMPRE contabilizado, independente de lançamentos manuais
    const ordersRevenueTotal = delivered.reduce((s, o) => s + (o.amount || (o.amount_cents || 0) / 100), 0);

    // Receita de lançamentos manuais do caixa (outras plataformas: iFood, AiqFome, Vokere, Extras)
    // "Vendas Diretas" nos lançamentos NÃO duplica porque os pedidos já entram separados
    const revByPlatform: Record<string, number> = {};

    // 1. Pedidos entregues = Vendas Diretas (sempre)
    if (ordersRevenueTotal > 0) {
        revByPlatform['Vendas Diretas'] = ordersRevenueTotal;
    }

    // 2. Lançamentos manuais por plataforma (excluindo "Vendas Diretas" para não duplicar)
    inEntries.forEach(e => {
        const src = detectPlatform(e.description || '', e.category || '');
        // Se for marcado como "Vendas Diretas" no lançamento manual, ignorar — já vem dos pedidos
        if (src === 'Vendas Diretas') return;
        revByPlatform[src] = (revByPlatform[src] || 0) + (e.amount || 0);
    });

    // Forma de pagamento: pedidos entregues + lançamentos manuais de entrada
    const revByPayment: Record<string, number> = {};
    delivered.forEach(o => {
        const pm = o.payment_method || 'Outros';
        revByPayment[pm] = (revByPayment[pm] || 0) + (o.amount || (o.amount_cents || 0) / 100);
    });
    inEntries.filter(e => detectPlatform(e.description || '', e.category || '') !== 'Vendas Diretas').forEach(e => {
        const pm = e.payment_method || 'Outros';
        revByPayment[pm] = (revByPayment[pm] || 0) + (e.amount || 0);
    });

    const expenseMap: Record<string, number> = {};
    outEntries.forEach(e => { const c = CAT_TO_EXPENSE[e.category] || 'Outras'; expenseMap[c] = (expenseMap[c] || 0) + (e.amount || 0); });
    expenses.filter(e => { if (!e.is_paid || !e.paid_at) return false; try { const pd = new Date(e.paid_at); return pd.getFullYear() === year && (pd.getMonth() + 1) === month; } catch { return false; } })
        .forEach(exp => { const c = detectExpenseCat(exp.description || ''); expenseMap[c] = (expenseMap[c] || 0) + (exp.amount || 0); });
    const expenseRows = EXPENSE_ORDER.map(l => ({ label: l, value: expenseMap[l] || 0 })).filter(r => r.value > 0);

    const revenueTotal = Object.values(revByPlatform).reduce((s, v) => s + v, 0);
    const totalIn = revenueTotal || (summary?.revenue ?? summary?.total_in) || 0;
    const totalOut = (summary?.expenses ?? summary?.total_out) || outEntries.reduce((s, e) => s + (e.amount || 0), 0);
    const profit = totalIn - totalOut;
    const orderCount = delivered.length;
    const totalPayments = Object.values(revByPayment).reduce((s, v) => s + v, 0);
    const pending = expenses.filter(e => !e.is_paid && (e.type === 'FIXED' || (!e.is_paid && e.due_date && new Date(e.due_date).getMonth() + 1 === month)));

    if (loading) return (
        <div className="flex flex-col items-center justify-center py-24 gap-4">
            <div className="relative w-14 h-14"><div className="animate-spin w-14 h-14 border-4 border-pink-200 border-t-pink-500 rounded-full" /><DollarSign size={20} className="text-pink-500 absolute inset-0 m-auto" /></div>
            <p className="text-sm text-gray-400">{loadingPhase}</p>
        </div>
    );

    return (
        <div className="space-y-5">
            {/* KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                    { label: 'Receita', value: `R$ ${fmt(totalIn)}`, sub: `${orderCount} pedidos + lançamentos`, color: 'text-green-700', bg: 'from-green-50 to-emerald-50 border-green-200', icon: <TrendingUp size={16} /> },
                    { label: 'Despesas', value: `R$ ${fmt(totalOut)}`, sub: `${totalIn > 0 ? Math.round((totalOut / totalIn) * 100) : 0}% da receita`, color: 'text-red-600', bg: 'from-red-50 to-rose-50 border-red-200', icon: <TrendingDown size={16} /> },
                    { label: profit >= 0 ? 'Lucro' : 'Prejuízo', value: `${profit < 0 ? '-' : ''}R$ ${fmt(Math.abs(profit))}`, sub: totalIn > 0 ? `Margem: ${((profit / totalIn) * 100).toFixed(1)}%` : '', color: profit >= 0 ? 'text-blue-700' : 'text-orange-600', bg: profit >= 0 ? 'from-blue-50 to-indigo-50 border-blue-200' : 'from-orange-50 to-amber-50 border-orange-200', icon: <DollarSign size={16} /> },
                    { label: 'Pedidos', value: String(orderCount), sub: orderCount > 0 ? `Ticket R$ ${fmt(ordersRevenueTotal / orderCount)}` : 'Nenhum entregue', color: 'text-pink-700', bg: 'from-pink-50 to-fuchsia-50 border-pink-200', icon: <ShoppingBag size={16} /> },
                ].map((k, i) => (
                    <div key={i} className={`bg-gradient-to-br ${k.bg} border rounded-2xl p-4`}>
                        <div className={`flex items-center gap-2 ${k.color} mb-2`}>{k.icon}<span className="text-xs font-bold uppercase">{k.label}</span></div>
                        <p className={`text-2xl font-black ${k.color}`}>{k.value}</p>
                        {k.sub && <p className="text-xs opacity-60 mt-1">{k.sub}</p>}
                    </div>
                ))}
            </div>

            {pending.length > 0 && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 flex items-start gap-3">
                    <AlertTriangle className="text-yellow-500 shrink-0" size={18} />
                    <div><p className="font-bold text-yellow-700 text-sm">{pending.length} despesa{pending.length > 1 ? 's' : ''} pendente{pending.length > 1 ? 's' : ''} — R$ {fmt(pending.reduce((s, e) => s + (e.amount || 0), 0))}</p>
                        <p className="text-xs text-yellow-600 mt-0.5 truncate">{pending.map(e => e.description).join(' • ')}</p></div>
                </div>
            )}

            {daily.length > 0 && (
                <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="font-bold text-gray-700 text-sm flex items-center gap-2"><BarChart2 size={15} className="text-pink-500" /> Faturamento Diário</h3>
                        <div className="flex gap-4 text-xs text-gray-400">
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-emerald-400 inline-block" /> Entradas</span>
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-rose-400 inline-block" /> Saídas</span>
                        </div>
                    </div>
                    <canvas ref={chartRef} className="w-full" />
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Receitas */}
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                    <div className="px-5 py-3.5 bg-gradient-to-r from-green-50 to-emerald-50 border-b border-green-100 flex items-center justify-between">
                        <h3 className="font-black text-green-700 text-sm uppercase flex items-center gap-2"><TrendingUp size={15} />Receitas</h3>
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] text-green-600 bg-green-100 px-2 py-0.5 rounded-full">{orderCount} pedidos</span>
                            <span className="text-xs font-bold text-green-600 bg-green-100 px-2 py-0.5 rounded-full">R$ {fmt(revenueTotal)}</span>
                        </div>
                    </div>
                    <div className="p-4 space-y-1">
                        {Object.entries(REVENUE_META).map(([platform, meta]) => {
                            const value = revByPlatform[platform] || 0;
                            const pct = revenueTotal > 0 ? (value / revenueTotal) * 100 : 0;
                            return (
                                <div key={platform}>
                                    <div className="flex items-center justify-between py-2">
                                        <div className="flex items-center gap-2">
                                            <span className={`w-7 h-7 rounded-lg ${meta.bg} flex items-center justify-center text-sm`}>{meta.icon}</span>
                                            <span className="text-sm font-medium text-gray-700">{platform}</span>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            {pct > 0 && <span className="text-xs text-gray-400">{pct.toFixed(1)}%</span>}
                                            <span className={`font-bold text-sm min-w-[90px] text-right ${value > 0 ? meta.color : 'text-gray-300'}`}>R$ {fmt(value)}</span>
                                        </div>
                                    </div>
                                    {value > 0 && <div className="h-1 bg-gray-100 rounded-full"><div className="h-1 rounded-full bg-green-400" style={{ width: `${pct}%` }} /></div>}
                                </div>
                            );
                        })}
                        <div className="flex justify-between pt-3 mt-2 border-t-2 border-green-100">
                            <span className="font-black text-green-700 text-sm uppercase">Total</span>
                            <span className="font-black text-green-700 text-xl">R$ {fmt(revenueTotal)}</span>
                        </div>
                    </div>
                </div>

                {/* Despesas */}
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                    <div className="px-5 py-3.5 bg-gradient-to-r from-red-50 to-rose-50 border-b border-red-100 flex items-center justify-between">
                        <h3 className="font-black text-red-600 text-sm uppercase flex items-center gap-2"><TrendingDown size={15} />Despesas</h3>
                        <span className="text-xs font-bold text-red-600 bg-red-100 px-2 py-0.5 rounded-full">R$ {fmt(totalOut)}</span>
                    </div>
                    <div className="p-4 space-y-1">
                        {expenseRows.length === 0
                            ? <div className="text-center py-10 text-gray-400"><Receipt size={32} className="mx-auto mb-2 opacity-30" /><p className="text-sm">Nenhuma despesa registrada</p></div>
                            : expenseRows.map(row => {
                                const pct = totalOut > 0 ? (row.value / totalOut) * 100 : 0;
                                return (
                                    <div key={row.label}>
                                        <div className="flex items-center justify-between py-2">
                                            <span className="text-sm font-medium text-gray-700">{row.label}</span>
                                            <div className="flex items-center gap-3">
                                                <span className="text-xs text-gray-400">{pct.toFixed(1)}%</span>
                                                <span className="font-bold text-sm text-red-600 min-w-[90px] text-right">R$ {fmt(row.value)}</span>
                                            </div>
                                        </div>
                                        <div className="h-1 bg-gray-100 rounded-full"><div className="h-1 rounded-full bg-red-300" style={{ width: `${pct}%` }} /></div>
                                    </div>
                                );
                            })
                        }
                        <div className="flex justify-between pt-3 mt-2 border-t-2 border-red-100">
                            <span className="font-black text-red-600 text-sm uppercase">Total</span>
                            <span className="font-black text-red-600 text-xl">R$ {fmt(totalOut)}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Payment methods */}
            {Object.keys(revByPayment).length > 0 && (
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
                        <h3 className="font-bold text-gray-700 text-sm flex items-center gap-2"><CreditCard size={15} className="text-pink-500" /> Receita por Forma de Pagamento</h3>
                    </div>
                    <div className="p-5 space-y-4">
                        {Object.entries(revByPayment).sort(([, a], [, b]) => b - a).map(([pm, amount]) => {
                            const pct = totalPayments > 0 ? (amount / totalPayments) * 100 : 0;
                            const color = PAY_COLORS[pm] || PAY_COLORS['Outros'];
                            const count = delivered.filter(o => (o.payment_method || 'Outros') === pm).length;
                            return (
                                <div key={pm}>
                                    <div className="flex items-center justify-between mb-1.5">
                                        <div className="flex items-center gap-2">
                                            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />
                                            <span className="text-sm font-medium text-gray-700">{pm}</span>
                                            {count > 0 && <span className="text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-full">{count} pedido{count !== 1 ? 's' : ''}</span>}
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className="text-xs font-bold text-gray-400">{pct.toFixed(1)}%</span>
                                            <span className="font-black text-sm text-gray-800 min-w-[90px] text-right">R$ {fmt(amount)}</span>
                                        </div>
                                    </div>
                                    <div className="h-2.5 bg-gray-100 rounded-full"><div className="h-2.5 rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} /></div>
                                </div>
                            );
                        })}
                        <div className="flex justify-between pt-3 border-t border-gray-100">
                            <span className="font-bold text-gray-600 text-sm">Total recebido</span>
                            <span className="font-black text-gray-800 text-lg">R$ {fmt(totalPayments)}</span>
                        </div>
                    </div>
                </div>
            )}

            {/* P&L */}
            <div className={`rounded-2xl border p-5 ${profit >= 0 ? 'bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200' : 'bg-gradient-to-r from-orange-50 to-amber-50 border-orange-200'}`}>
                <div className="flex items-center justify-between flex-wrap gap-4">
                    <div>
                        <p className={`font-black text-lg ${profit >= 0 ? 'text-blue-800' : 'text-orange-800'}`}>{profit >= 0 ? '✅' : '⚠️'} {profit >= 0 ? 'Lucro' : 'Prejuízo'} em {MONTHS[month - 1]} {year}</p>
                        <p className="text-sm text-gray-500 mt-1">Receita <strong>R$ {fmt(totalIn)}</strong> − Despesas <strong>R$ {fmt(totalOut)}</strong></p>
                    </div>
                    <p className={`text-4xl font-black ${profit >= 0 ? 'text-blue-700' : 'text-orange-600'}`}>{profit < 0 ? '−' : '+'}R$ {fmt(Math.abs(profit))}</p>
                </div>
            </div>
        </div>
    );
}

// ─── View: Caixa ──────────────────────────────────────────────────────────────

const PLATFORMS = ['Vendas Diretas', 'iFood', 'AiqFome', 'Vokere', 'Outros'];
const PLATFORM_ICONS: Record<string, string> = {
    'Vendas Diretas': '🛒', 'iFood': '🍕', 'AiqFome': '🍔', 'Vokere': '📱', 'Outros': '✨',
};

function ViewCaixa({ allOrders }: { allOrders: any[] }) {
    const today = new Date().toISOString().slice(0, 10);
    const [entries, setEntries] = useState<any[]>([]);
    const [date, setDate] = useState(today);
    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState({
        type: 'IN', description: '', amount: '', category: 'vendas',
        payment_method: 'PIX', platform: 'Vendas Diretas', customCategory: ''
    });
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);

    const load = useCallback(async (spinner = true) => {
        if (spinner) setLoading(true);
        try { setEntries((await api.getCashEntries({ date })) || []); }
        catch { setEntries([]); }
        finally { if (spinner) setLoading(false); }
    }, [date]);

    const CATEGORIES: Record<string, string> = {
        vendas: '💰 Vendas',
        ingredientes: '🧁 Ingredientes',
        embalagens: '📦 Embalagens',
        adesivos: '🏷️ Adesivos',
        receita_federal: '🏛️ Receita Federal',
        transporte: '🚗 Transporte',
        marketing: '📣 Marketing',
        funcionarios: '👥 Funcionários',
        gasto_pessoal: '👤 Gasto Pessoal',
        outros: '📋 Outros'
    };
    const getCatLabel = (c: string) => CATEGORIES[c] || `📋 ${c.charAt(0).toUpperCase() + c.slice(1)}`;

    useEffect(() => { load(); }, [load]);

    // Pedidos do dia que já foram entregues — para mostrar ao lado dos lançamentos
    const dayOrders = allOrders.filter(o => {
        const d = (o.created_at || '').slice(0, 10);
        return d === date && o.status?.toUpperCase() === 'DELIVERED';
    });
    const dayOrdersTotal = dayOrders.reduce((s, o) => s + (o.amount || (o.amount_cents || 0) / 100), 0);

    const manualIn = entries.filter(e => e.type === 'IN');
    const manualOut = entries.filter(e => e.type === 'OUT');
    const totalManualIn = manualIn.reduce((s, e) => s + (e.amount || 0), 0);
    const totalManualOut = manualOut.reduce((s, e) => s + (e.amount || 0), 0);
    const totalIn = totalManualIn + dayOrdersTotal;
    const totalOut = totalManualOut;
    const balance = totalIn - totalOut;

    const prevDay = () => {
        const d = new Date(date + 'T12:00:00');
        d.setDate(d.getDate() - 1);
        setDate(d.toISOString().slice(0, 10));
    };
    const nextDay = () => {
        const d = new Date(date + 'T12:00:00');
        d.setDate(d.getDate() + 1);
        if (d.toISOString().slice(0, 10) <= today) setDate(d.toISOString().slice(0, 10));
    };
    const isToday = date === today;
    const fmtDate = (d: string) => {
        const dt = new Date(d + 'T12:00:00');
        return dt.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
    };

    const addEntry = async () => {
        if (!form.description || !form.amount) return alert('Preencha todos os campos');
        setSaving(true);
        // Para entradas: prefixar com a plataforma na descrição para que o Resumo detecte corretamente
        const desc = form.type === 'IN' && form.platform !== 'Vendas Diretas'
            ? `${form.platform}: ${form.description}`
            : form.description;
        const catValue = form.category === 'outros' && form.customCategory ? form.customCategory : form.category;
        try {
            await api.addCashEntry({ ...form, description: desc, category: catValue, date });
            setShowForm(false);
            setForm({ type: 'IN', description: '', amount: '', category: 'vendas', payment_method: 'PIX', platform: 'Vendas Diretas', customCategory: '' });
            load(false);
        } finally { setSaving(false); }
    };

    const deleteEntry = async (id: string) => {
        if (!window.confirm('Remover este lançamento?')) return;
        try { await api.deleteCashEntry?.(id); load(false); } catch { /* sem endpoint de delete */ }
    };

    return (
        <div>
            {/* Date navigation */}
            <div className="flex items-center justify-between mb-5 gap-3 flex-wrap">
                <div className="flex items-center gap-1 bg-white border border-gray-200 rounded-xl shadow-sm">
                    <button onClick={prevDay} className="w-9 h-9 flex items-center justify-center rounded-l-xl hover:bg-pink-50 text-gray-400 hover:text-pink-500">
                        <ChevronLeft size={18} />
                    </button>
                    <div className="relative">
                        <input type="date" value={date} max={today} onChange={e => setDate(e.target.value)}
                            className="opacity-0 absolute inset-0 w-full h-full cursor-pointer" />
                        <div className="px-4 py-2 min-w-[140px] text-center">
                            <p className="font-bold text-gray-800 text-sm">{isToday ? 'Hoje' : fmtDate(date)}</p>
                            <p className="text-[10px] text-gray-400">{date}</p>
                        </div>
                    </div>
                    <button onClick={nextDay} disabled={isToday}
                        className={`w-9 h-9 flex items-center justify-center rounded-r-xl transition-colors ${isToday ? 'text-gray-200 cursor-not-allowed' : 'hover:bg-pink-50 text-gray-400 hover:text-pink-500'}`}>
                        <ChevronRight size={18} />
                    </button>
                </div>
                <button onClick={() => setShowForm(true)}
                    className="bg-pink-500 text-white px-4 py-2 rounded-xl font-bold text-sm hover:bg-pink-600 flex items-center gap-2">
                    <Plus size={16} /> Lançamento
                </button>
            </div>

            {/* KPIs do dia */}
            <div className="grid grid-cols-3 gap-3 mb-5">
                <div className="bg-green-50 border border-green-200 rounded-xl p-3">
                    <div className="flex items-center gap-1.5 text-green-600 mb-1"><TrendingUp size={14} /><span className="text-[10px] font-bold uppercase">Entradas</span></div>
                    <p className="text-xl font-black text-green-700">R$ {fmt(totalIn)}</p>
                    {dayOrdersTotal > 0 && totalManualIn > 0 && (
                        <p className="text-[10px] text-green-500 mt-0.5">{dayOrders.length} pedidos + manual</p>
                    )}
                </div>
                <div className="bg-red-50 border border-red-200 rounded-xl p-3">
                    <div className="flex items-center gap-1.5 text-red-500 mb-1"><TrendingDown size={14} /><span className="text-[10px] font-bold uppercase">Saídas</span></div>
                    <p className="text-xl font-black text-red-600">R$ {fmt(totalOut)}</p>
                </div>
                <div className={`${balance >= 0 ? 'bg-blue-50 border-blue-200' : 'bg-orange-50 border-orange-200'} border rounded-xl p-3`}>
                    <div className="flex items-center gap-1.5 text-blue-600 mb-1"><DollarSign size={14} /><span className="text-[10px] font-bold uppercase">Saldo</span></div>
                    <p className={`text-xl font-black ${balance >= 0 ? 'text-blue-700' : 'text-orange-600'}`}>R$ {fmt(balance)}</p>
                </div>
            </div>

            {/* Modal de lançamento */}
            {showForm && (
                <div className="fixed inset-0 bg-black/40 flex items-end md:items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-md">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="font-bold text-gray-800">Novo Lançamento</h3>
                            <button onClick={() => setShowForm(false)}><X size={20} className="text-gray-400" /></button>
                        </div>
                        <div className="space-y-3">
                            {/* Tipo */}
                            <div className="grid grid-cols-2 gap-2">
                                <label className={`flex items-center justify-center gap-2 p-3 border-2 rounded-xl cursor-pointer font-bold text-sm ${form.type === 'OUT' ? 'border-red-500 bg-red-50' : 'border-gray-200 bg-white text-gray-500'}`}>
                                    <input type="radio" value="OUT" checked={form.type === 'OUT'} onChange={e => setForm({ ...form, type: e.target.value, category: 'ingredientes' })} className="hidden" />
                                    ↓ Saída
                                </label>
                                <label className={`flex items-center justify-center gap-2 p-3 border-2 rounded-xl cursor-pointer font-bold text-sm ${form.type === 'IN' ? 'border-green-500 bg-green-50' : 'border-gray-200 bg-white text-gray-500'}`}>
                                    <input type="radio" value="IN" checked={form.type === 'IN'} onChange={e => setForm({ ...form, type: e.target.value, category: 'vendas' })} className="hidden" />
                                    ↑ Entrada
                                </label>
                            </div>

                            {/* Plataforma — só para entradas */}
                            {form.type === 'IN' && (
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-1">Plataforma / Origem</label>
                                    <div className="flex flex-wrap gap-2">
                                        {PLATFORMS.map(p => (
                                            <button key={p} type="button" onClick={() => setForm({ ...form, platform: p })}
                                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${form.platform === p ? 'bg-pink-500 text-white border-pink-500' : 'bg-gray-50 text-gray-600 border-gray-200 hover:border-pink-300'}`}>
                                                {PLATFORM_ICONS[p]} {p}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Descrição */}
                            <div>
                                <label className="block text-xs font-bold text-gray-600 mb-1">Descrição *</label>
                                <input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
                                    placeholder={form.type === 'IN' ? 'Ex: Repasse semana 1, Venda avulsa...' : 'Ex: Compra ingredientes, Gasolina...'}
                                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-1">Valor (R$) *</label>
                                    <input type="number" step="0.01" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })}
                                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-1">
                                        {form.type === 'OUT' ? 'Categoria' : 'Pagamento'}
                                    </label>
                                    {form.type === 'OUT' ? (
                                        <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}
                                            className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none">
                                            <option value="ingredientes">🧁 Ingredientes</option>
                                            <option value="embalagens">📦 Embalagens</option>
                                            <option value="adesivos">🏷️ Adesivos</option>
                                            <option value="receita_federal">🏛️ Receita Federal</option>
                                            <option value="transporte">🚗 Transporte</option>
                                            <option value="marketing">📣 Marketing</option>
                                            <option value="funcionarios">👥 Funcionários</option>
                                            <option value="gasto_pessoal">👤 Gasto Pessoal</option>
                                            <option value="outros">📋 Outros</option>
                                        </select>
                                    ) : (
                                        <select value={form.payment_method} onChange={e => setForm({ ...form, payment_method: e.target.value })}
                                            className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none">
                                            {['PIX', 'Dinheiro', 'Cartão de Crédito', 'Cartão de Débito', 'Transferência'].map(p => <option key={p}>{p}</option>)}
                                        </select>
                                    )}
                                </div>
                            </div>
                            {form.category === 'outros' && (
                                <div className="mt-1 animate-in slide-in-from-top-2">
                                    <label className="block text-[10px] font-black uppercase text-pink-500 mb-1 ml-1">Nome do Outro Tipo</label>
                                    <input value={form.customCategory} onChange={e => setForm({ ...form, customCategory: e.target.value })}
                                        placeholder="Digite o tipo da saída..."
                                        className="w-full border-2 border-pink-100 bg-pink-50/30 rounded-xl px-3 py-2 text-sm focus:border-pink-500 focus:ring-0 outline-none transition-all" />
                                </div>
                            )}
                        </div>
                        <button onClick={addEntry} disabled={saving}
                            className={`mt-4 w-full py-3 rounded-xl font-bold transition-colors disabled:opacity-50 ${form.type === 'IN' ? 'bg-green-500 hover:bg-green-600' : 'bg-red-500 hover:bg-red-600'} text-white`}>
                            {saving ? 'Salvando...' : form.type === 'IN' ? '+ Registrar Entrada' : '− Registrar Saída'}
                        </button>
                    </div>
                </div>
            )}

            {/* Histórico do dia */}
            {loading ? (
                <div className="flex justify-center py-12"><div className="animate-spin w-8 h-8 border-4 border-pink-500 border-t-transparent rounded-full" /></div>
            ) : (
                <div className="space-y-3">
                    {/* Pedidos entregues do dia */}
                    {dayOrders.length > 0 && (
                        <div>
                            <p className="text-xs font-bold uppercase text-gray-400 mb-2 flex items-center gap-1.5">
                                <ShoppingBag size={12} /> Pedidos entregues ({dayOrders.length}) · R$ {fmt(dayOrdersTotal)}
                            </p>
                            {dayOrders.map(o => (
                                <div key={o.id} className="bg-green-50 border border-green-100 rounded-xl p-3 mb-2">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs font-black text-gray-600">#{(o.id || '').toString().toUpperCase().slice(-6)}</span>
                                                <span className="text-xs text-gray-500">{o.customer_name}</span>
                                            </div>
                                            <div className="flex items-center gap-2 mt-0.5">
                                                <span className="text-[10px] text-gray-400">{o.payment_method || '—'}</span>
                                                {o.items?.length > 0 && (
                                                    <span className="text-[10px] text-gray-400 truncate max-w-[160px]">
                                                        {o.items.map((i: any) => `${i.quantity}× ${i.name}`).join(', ')}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <span className="font-black text-green-700 text-sm">+R$ {fmt(o.amount || (o.amount_cents || 0) / 100)}</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Lançamentos manuais de entrada */}
                    {manualIn.length > 0 && (
                        <div>
                            <p className="text-xs font-bold uppercase text-gray-400 mb-2 flex items-center gap-1.5">
                                <TrendingUp size={12} /> Entradas manuais ({manualIn.length})
                            </p>
                            {manualIn.map(e => (
                                <div key={e.id} className="bg-white border border-gray-100 rounded-xl p-3 mb-2 flex items-center justify-between">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-8 h-8 rounded-xl bg-green-100 flex items-center justify-center shrink-0 text-sm">
                                            {PLATFORM_ICONS[detectPlatform(e.description || '', e.category || '')] || '↑'}
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-sm font-medium text-gray-800 truncate">{e.description}</p>
                                            <p className="text-[10px] text-gray-400 font-medium">{e.payment_method || '—'} • {getCatLabel(e.category)}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <span className="font-black text-green-600">+R$ {fmt(e.amount || 0)}</span>
                                        {api.deleteCashEntry && (
                                            <button onClick={() => deleteEntry(e.id)} className="w-6 h-6 flex items-center justify-center text-gray-300 hover:text-red-400 rounded-lg">
                                                <X size={13} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Lançamentos de saída */}
                    {manualOut.length > 0 && (
                        <div>
                            <p className="text-xs font-bold uppercase text-gray-400 mb-2 flex items-center gap-1.5">
                                <TrendingDown size={12} /> Saídas ({manualOut.length})
                            </p>
                            {manualOut.map(e => (
                                <div key={e.id} className="bg-white border border-gray-100 rounded-xl p-3 mb-2 flex items-center justify-between">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-8 h-8 rounded-xl bg-red-100 flex items-center justify-center shrink-0 text-sm">↓</div>
                                        <div className="min-w-0">
                                            <p className="text-sm font-medium text-gray-800 truncate">{e.description}</p>
                                            <p className="text-[10px] text-gray-400 font-medium">{e.payment_method || '—'} • {getCatLabel(e.category)}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <span className="font-black text-red-500">−R$ {fmt(e.amount || 0)}</span>
                                        {api.deleteCashEntry && (
                                            <button onClick={() => deleteEntry(e.id)} className="w-6 h-6 flex items-center justify-center text-gray-300 hover:text-red-400 rounded-lg">
                                                <X size={13} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {dayOrders.length === 0 && entries.length === 0 && (
                        <div className="text-center py-16 text-gray-400">
                            <CreditCard size={48} className="mx-auto mb-4 opacity-30" />
                            <p className="font-medium">Nenhum movimento em {fmtDate(date)}</p>
                            <p className="text-xs mt-1">Sem pedidos entregues nem lançamentos</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

// ─── View: Despesas ───────────────────────────────────────────────────────────

// ─── View: Despesas ───────────────────────────────────────────────────────────
// PATCH: corrige tipos enviados ao backend para evitar 500 no D1.
// Substitua a função ViewDespesas inteira no FinanceiroPage.tsx por esta.

function ViewDespesas({ expenses, onReload }: { expenses: any[]; onReload: () => void }) {
    const [showForm, setShowForm] = useState(false);
    const [editItem, setEditItem] = useState<any>(null);
    const CATEGORIES = [
        { value: 'ingredientes',    label: '🧁 Ingredientes' },
        { value: 'embalagens',      label: '📦 Embalagens' },
        { value: 'adesivos',        label: '🏷️ Adesivos' },
        { value: 'receita_federal', label: '🏛️ Receita Federal' },
        { value: 'transporte',      label: '🚗 Transporte' },
        { value: 'marketing',       label: '📣 Marketing' },
        { value: 'funcionarios',    label: '👥 Funcionários' },
        { value: 'gasto_pessoal',   label: '👤 Gasto Pessoal' },
        { value: 'outros',          label: '📋 Outros' },
    ];
    const getCatLabel = (val: string) => CATEGORIES.find(c => c.value === val)?.label ?? `📋 ${val.charAt(0).toUpperCase() + val.slice(1)}`;

    const [form, setForm] = useState({
        description: '', amount: '', type: 'FIXED', 
        due_day: '', due_date: '', notes: '', is_paid: false, category: 'outros', customCategory: ''
    });
    const [saving, setSaving] = useState(false);

    const openNew = () => {
        setEditItem(null);
        setForm({ description: '', amount: '', type: 'FIXED', due_day: '', due_date: '', notes: '', is_paid: false, category: 'outros', customCategory: '' });
        setShowForm(true);
    };
    const openEdit = (e: any) => {
        setEditItem(e);
        const isStandard = CATEGORIES.some(c => c.value === e.category);
        setForm({
            description: e.description || '',
            amount: String(e.amount || ''),
            type: e.type || 'FIXED',
            due_day: e.due_day != null ? String(e.due_day) : '',
            due_date: e.due_date || '',
            notes: e.notes || '',
            is_paid: !!e.is_paid,
            category: isStandard ? (e.category || 'outros') : 'outros',
            customCategory: isStandard ? '' : (e.category || ''),
        });
        setShowForm(true);
    };

    // Sanitiza todos os campos antes de enviar ao backend.
    // O D1 é estrito com tipos — strings numéricas viram erro de schema.
    const buildPayload = (overrides: Record<string, any> = {}) => {
        const amountNum = parseFloat(form.amount);
        const dueDayNum = form.due_day !== '' ? parseInt(form.due_day, 10) : null;

        return {
            ...(editItem ? { id: editItem.id } : {}),
            description: form.description.trim(),
            amount: isNaN(amountNum) ? 0 : amountNum,          // number, nunca string
            type: form.type,
            due_day: dueDayNum,                                  // number | null
            due_date: form.due_date || null,                     // string | null
            notes: form.notes.trim() || null,
            is_paid: form.is_paid ? 1 : 0,                      // D1 usa 0/1 para boolean
            paid_at: form.is_paid ? new Date().toISOString().slice(0, 10) : null,
            category: form.category || 'outros',
            ...overrides,
        };
    };

    const save = async () => {
        if (!form.description.trim()) return alert('Informe a descrição.');
        if (!form.amount || isNaN(parseFloat(form.amount))) return alert('Informe um valor válido.');
        const catValue = form.category === 'outros' && form.customCategory ? form.customCategory : form.category;
        setSaving(true);
        try {
            await api.saveExpense(buildPayload({ category: catValue }));
            setShowForm(false);
            onReload();
        } catch (err: any) {
            alert(`Erro ao salvar: ${err?.message || 'tente novamente'}`);
        } finally {
            setSaving(false);
        }
    };

    const markPaid = async (exp: any) => {
        const paidAt = new Date().toISOString().slice(0, 10);
        setSaving(true);
        try {
            await api.saveExpense({
                id: exp.id,
                description: exp.description,
                amount: typeof exp.amount === 'string' ? parseFloat(exp.amount) : exp.amount,
                type: exp.type,
                due_day: exp.due_day ?? null,
                due_date: exp.due_date || null,
                notes: exp.notes || null,
                is_paid: 1,
                paid_at: paidAt,
            });
            await api.addCashEntry({
                type: 'OUT',
                description: `Despesa: ${exp.description}`,
                amount: typeof exp.amount === 'string' ? parseFloat(exp.amount) : exp.amount,
                category: exp.category || 'despesas',
                payment_method: 'PIX',
                date: paidAt,
            });
            onReload();
        } catch (err: any) {
            alert(`Erro ao marcar como pago: ${err?.message || 'tente novamente'}`);
        } finally {
            setSaving(false);
        }
    };

    const today = new Date().toISOString().slice(0, 10);
    const overdue = expenses.filter(e => !e.is_paid && e.due_date && e.due_date < today);
    const dueSoon = expenses.filter(e => !e.is_paid && e.due_date && e.due_date >= today && e.due_date <= new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));

    return (
        <div>
            <div className="flex justify-end mb-5">
                <button onClick={openNew} className="bg-pink-500 text-white px-4 py-2 rounded-xl font-bold text-sm hover:bg-pink-600 flex items-center gap-2">
                    <Plus size={16} /> Nova Despesa
                </button>
            </div>

            {overdue.length > 0 && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-3 flex items-start gap-3">
                    <AlertTriangle className="text-red-500 shrink-0" size={20} />
                    <div>
                        <p className="font-bold text-red-700">🔴 {overdue.length} despesa{overdue.length > 1 ? 's' : ''} vencida{overdue.length > 1 ? 's' : ''}!</p>
                        <p className="text-sm text-red-600">{overdue.map(e => e.description).join(' • ')}</p>
                    </div>
                </div>
            )}
            {dueSoon.length > 0 && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 mb-3 flex items-start gap-3">
                    <Calendar className="text-yellow-600 shrink-0" size={20} />
                    <div>
                        <p className="font-bold text-yellow-700">⚠️ {dueSoon.length} vence{dueSoon.length > 1 ? 'm' : ''} nos próximos 7 dias</p>
                        <p className="text-sm text-yellow-600">{dueSoon.map(e => `${e.description} (${e.due_date})`).join(' • ')}</p>
                    </div>
                </div>
            )}

            {showForm && (
                <div className="fixed inset-0 bg-black/40 flex items-end md:items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="font-bold text-gray-800">{editItem ? 'Editar' : 'Nova'} Despesa</h3>
                            <button onClick={() => setShowForm(false)}><X size={20} className="text-gray-400" /></button>
                        </div>
                        <div className="space-y-3">
                            <div>
                                <label className="block text-xs font-bold text-gray-600 mb-1">Descrição *</label>
                                <input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
                                    placeholder="Ex: Conta de luz, Aluguel..."
                                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-1">Valor (R$) *</label>
                                    <input type="number" step="0.01" min="0" value={form.amount}
                                        onChange={e => setForm({ ...form, amount: e.target.value })}
                                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-1">Tipo</label>
                                    <select value={form.type} onChange={e => setForm({ ...form, type: e.target.value, due_day: '', due_date: '' })}
                                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none">
                                        <option value="FIXED">Fixa (mensal)</option>
                                        <option value="INSTALLMENT">A Prazo</option>
                                    </select>
                                </div>
                            </div>
                            {form.type === 'FIXED' && (
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-1">Dia do vencimento</label>
                                    <input type="number" min="1" max="31" value={form.due_day}
                                        onChange={e => setForm({ ...form, due_day: e.target.value })}
                                        placeholder="Ex: 10"
                                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                                </div>
                            )}
                            {form.type === 'INSTALLMENT' && (
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-1">Data de vencimento</label>
                                    <input type="date" value={form.due_date}
                                        onChange={e => setForm({ ...form, due_date: e.target.value })}
                                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                                </div>
                            )}
                            <div>
                                <label className="block text-xs font-bold text-gray-600 mb-1">Tipo de Despesa</label>
                                <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}
                                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none">
                                    {CATEGORIES.map(c => (
                                        <option key={c.value} value={c.value}>{c.label}</option>
                                    ))}
                                </select>
                            </div>
                            {form.category === 'outros' && (
                                <div className="mt-2 animate-in slide-in-from-top-2">
                                    <label className="block text-[10px] font-black uppercase text-pink-500 mb-1 ml-1">Nome do Outro Tipo</label>
                                    <input value={form.customCategory} onChange={e => setForm({ ...form, customCategory: e.target.value })}
                                        placeholder="Digite o tipo da despesa..."
                                        className="w-full border-2 border-pink-100 bg-pink-50/30 rounded-xl px-3 py-2 text-sm focus:border-pink-500 focus:ring-0 outline-none transition-all" />
                                </div>
                            )}
                            <div>
                                <label className="block text-xs font-bold text-gray-600 mb-1">Observações</label>
                                <input value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })}
                                    placeholder="Opcional..."
                                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                            </div>
                            <label className="flex items-center gap-3 cursor-pointer">
                                <div className={`w-10 h-6 rounded-full relative transition-colors ${form.is_paid ? 'bg-green-500' : 'bg-gray-200'}`}>
                                    <span className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${form.is_paid ? 'translate-x-5' : 'translate-x-1'}`} />
                                </div>
                                <input type="checkbox" className="hidden" checked={form.is_paid}
                                    onChange={e => setForm({ ...form, is_paid: e.target.checked })} />
                                <span className="text-sm font-medium text-gray-700">Já pago</span>
                            </label>
                        </div>
                        <button onClick={save} disabled={saving}
                            className="mt-4 w-full bg-pink-500 text-white py-3 rounded-xl font-bold hover:bg-pink-600 disabled:opacity-50 transition-colors">
                            {saving ? 'Salvando...' : 'Salvar Despesa'}
                        </button>
                    </div>
                </div>
            )}

            <div className="space-y-3">
                {['Não Pago', 'Pago'].map(group => {
                    const isPaid = group === 'Pago';
                    const grouped = expenses.filter(e => !!e.is_paid === isPaid);
                    if (!grouped.length) return null;
                    return (
                        <div key={group}>
                            <h3 className="text-xs font-bold uppercase text-gray-400 mb-2">{group}</h3>
                            {grouped.map(exp => {
                                const isOverdue = !exp.is_paid && exp.due_date && exp.due_date < today;
                                return (
                                    <div key={exp.id}
                                        className={`bg-white border rounded-xl p-4 mb-2 ${isOverdue ? 'border-red-200 bg-red-50' : 'border-gray-100'}`}>
                                        <div className="flex items-start justify-between gap-3 flex-wrap">
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <p className="font-bold text-gray-800">{exp.description}</p>
                                                    <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${exp.type === 'FIXED' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'}`}>
                                                        {exp.type === 'FIXED' ? 'Fixa' : 'A Prazo'}
                                                    </span>
                                                    {exp.category && (
                                                        <span className="text-[10px] uppercase px-2 py-0.5 rounded-md font-black bg-pink-100 text-pink-700">
                                                            {getCatLabel(exp.category)}
                                                        </span>
                                                    )}
                                                    {isOverdue && <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded-full font-bold">Vencida!</span>}
                                                </div>
                                                <p className="text-xs text-gray-400 mt-1">
                                                    {exp.type === 'FIXED' ? `Vence dia ${exp.due_day}` : `Vence: ${exp.due_date || '—'}`}
                                                    {exp.notes && ` • ${exp.notes}`}
                                                </p>
                                                {exp.paid_at && (
                                                    <p className="text-xs text-green-600 mt-0.5">
                                                        Pago em {new Date(exp.paid_at).toLocaleDateString('pt-BR')}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-3 shrink-0">
                                                <span className="font-black text-lg text-gray-800">R$ {fmt(exp.amount)}</span>
                                                {!exp.is_paid && (
                                                    <button onClick={() => markPaid(exp)} disabled={saving}
                                                        className="bg-green-100 text-green-700 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-green-200 flex items-center gap-1 disabled:opacity-50">
                                                        <CheckCircle size={13} /> Pago
                                                    </button>
                                                )}
                                                <button onClick={() => openEdit(exp)}
                                                    className="text-xs text-blue-600 font-bold hover:underline">
                                                    Editar
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    );
                })}
                {expenses.length === 0 && (
                    <div className="text-center py-12 text-gray-400">
                        <Receipt size={40} className="mx-auto mb-3 opacity-30" />
                        <p>Nenhuma despesa cadastrada</p>
                    </div>
                )}
            </div>
        </div>
    );
}

// ─── Main export ──────────────────────────────────────────────────────────────

const VIEWS_CFG: { id: View; label: string; icon: React.ElementType }[] = [
    { id: 'resumo', label: 'Resumo', icon: BarChart2 },
    { id: 'caixa', label: 'Caixa', icon: CreditCard },
    { id: 'despesas', label: 'Despesas', icon: Receipt },
];

export default function FinanceiroPage({ initialView = 'resumo' }: { initialView?: View }) {
    const now = new Date();
    const [view, setView] = useState<View>(initialView);
    const [year, setYear] = useState(now.getFullYear());
    const [month, setMonth] = useState(now.getMonth() + 1);

    const [summary, setSummary] = useState<any>(null);
    const [daily, setDaily] = useState<any[]>([]);
    const [cashEntries, setCashEntries] = useState<any[]>([]);
    const [orders, setOrders] = useState<any[]>([]);
    const [expenses, setExpenses] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingPhase, setPhase] = useState('');

    const startDate = `${year}-${pad(month)}-01`;
    const endDate = `${year}-${pad(month)}-${daysInMonth(year, month)}`;
    const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1;

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setPhase('Carregando resumo...');
            const [s, d, exp] = await Promise.all([
                api.getReportSummary(startDate, endDate).catch(() => null),
                api.getReportDaily(startDate, endDate).catch(() => []),
                api.getExpenses().catch(() => []),
            ]);
            setSummary(s); setDaily(d || []); setExpenses(exp || []);

            setPhase('Buscando lançamentos...');
            const entries = await fetchAllDays(year, month, d => api.getCashEntries({ date: d }));
            setCashEntries(entries);

            setPhase('Consolidando pedidos...');
            const ords = await fetchAllDays(year, month, d => api.getOrders({ date: d }).catch(() => []));
            setOrders(ords);
        } finally { setLoading(false); setPhase(''); }
    }, [year, month]);

    useEffect(() => { load(); }, [load]);

    const prevMonth = () => { if (month === 1) { setMonth(12); setYear(y => y - 1); } else setMonth(m => m - 1); };
    const nextMonth = () => { if (isCurrentMonth) return; if (month === 12) { setMonth(1); setYear(y => y + 1); } else setMonth(m => m + 1); };

    return (
        <div>
            {/* Header */}
            <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
                <h2 className="text-2xl font-extrabold text-gray-800 flex items-center gap-2">
                    <DollarSign className="text-pink-500" /> Financeiro
                </h2>
                <div className="flex items-center gap-3">
                    {/* Month nav (only for resumo) */}
                    {view === 'resumo' && (
                        <div className="flex items-center gap-1 bg-white border border-gray-200 rounded-xl px-2 py-2 shadow-sm">
                            <button onClick={prevMonth} className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-pink-50 text-gray-400 hover:text-pink-500"><ChevronLeft size={16} /></button>
                            <span className="font-bold text-gray-800 text-sm min-w-[130px] text-center">{MONTHS[month - 1]} {year}</span>
                            <button onClick={nextMonth} className={`w-7 h-7 flex items-center justify-center rounded-lg transition-colors ${isCurrentMonth ? 'text-gray-200 cursor-not-allowed' : 'text-gray-400 hover:bg-pink-50 hover:text-pink-500'}`}><ChevronRight size={16} /></button>
                        </div>
                    )}
                    <button onClick={load} disabled={loading} className="flex items-center gap-1.5 bg-pink-50 text-pink-600 px-3 py-2 rounded-xl text-sm font-bold hover:bg-pink-100 disabled:opacity-50">
                        <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Atualizar
                    </button>
                </div>
            </div>

            {/* Sub-tabs */}
            <div className="flex bg-gray-100 rounded-2xl p-1 gap-1 mb-5 w-fit">
                {VIEWS_CFG.map(v => {
                    const Icon = v.icon;
                    return (
                        <button key={v.id} onClick={() => setView(v.id)}
                            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${view === v.id ? 'bg-white shadow text-pink-600' : 'text-gray-500 hover:text-gray-700'}`}>
                            <Icon size={14} />{v.label}
                        </button>
                    );
                })}
            </div>

            {/* Todas as views ficam montadas — hidden preserva o estado ao trocar de aba */}
            <div className={view === 'resumo' ? 'block' : 'hidden'}>
                <ViewResumo year={year} month={month} cashEntries={cashEntries} orders={orders} expenses={expenses} daily={daily} summary={summary} loading={loading} loadingPhase={loadingPhase} />
            </div>
            <div className={view === 'caixa' ? 'block' : 'hidden'}>
                <ViewCaixa allOrders={orders} />
            </div>
            <div className={view === 'despesas' ? 'block' : 'hidden'}>
                <ViewDespesas expenses={expenses} onReload={load} />
            </div>
        </div>
    );
}