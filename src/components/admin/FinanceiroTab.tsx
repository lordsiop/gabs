import { useEffect, useState, useRef, useCallback } from 'react';
import { api } from '../../services/api';
import {
    DollarSign, TrendingUp, TrendingDown, ShoppingBag, BarChart2,
    CreditCard, RefreshCw, ChevronLeft, ChevronRight, AlertTriangle,
    Receipt, Package, Loader2
} from 'lucide-react';

// ─── Constants ────────────────────────────────────────────────────────────────

const MONTHS_PT = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const PAYMENT_COLORS: Record<string, string> = {
    'PIX': '#ec4899',
    'Dinheiro': '#22c55e',
    'Cartão de Crédito': '#8b5cf6',
    'Cartão de Débito': '#3b82f6',
    'Transferência': '#f59e0b',
    'Outros': '#94a3b8',
};

// Cash OUT category → spreadsheet expense label
const CASH_CATEGORY_TO_EXPENSE: Record<string, string> = {
    ingredientes: 'Matéria Prima',
    embalagens: 'Embalagens',
    marketing: 'Marketing',
    transporte: 'Gasolina',
    outros: 'Gasto Extra',
    despesas: 'Despesas Fixas',
};

// Revenue platform detection from cash entry description
function detectPlatform(desc: string, category: string): string {
    const d = (desc || '').toLowerCase();
    if (d.includes('ifood') || d.includes('i food')) return 'iFood';
    if (d.includes('aiqfome') || d.includes('aiq ')) return 'AiqFome';
    if (d.includes('vokere')) return 'Vokere';
    if (category !== 'vendas') return 'Extras';
    return 'Vendas Diretas';
}

// Expense category from description (for DespesasTab items)
function detectExpenseCat(desc: string): string {
    const d = (desc || '').toLowerCase();
    if (d.includes('funcionario') || d.includes('salario') || d.includes('func') || d.includes('colaborador')) return 'Funcionários';
    if (d.includes('gasolina') || d.includes('combustivel') || d.includes('uber') || d.includes('petroleo')) return 'Gasolina';
    if (d.includes('entregador') || d.includes('motoboy') || d.includes('moto ')) return 'Entregador';
    if (d.includes('marketing') || d.includes('publicidade') || d.includes('instagram') || d.includes('trafego')) return 'Marketing';
    if (d.includes('receita federal') || d.includes('imposto') || d.includes('mei') || d.includes(' das') || d.includes('tributo')) return 'Receita Federal';
    if (d.includes('revendedor') || d.includes('revenda')) return 'Revendas';
    if (d.includes('embalagem') || d.includes('saquinho') || d.includes('caixinha')) return 'Embalagens';
    if (d.includes('ingrediente') || d.includes('leite') || d.includes('creme') || d.includes('acucar') || d.includes('materia prima')) return 'Matéria Prima';
    if (d.includes('adesivo') || d.includes('etiqueta')) return 'Adesivos';
    return 'Outras';
}

// Expense display order (matching the spreadsheet)
const EXPENSE_ORDER = [
    'Matéria Prima', 'Embalagens', 'Adesivos', 'Gasolina',
    'Entregador', 'Funcionários', 'Receita Federal', 'Marketing',
    'Revendas', 'Despesas Fixas', 'Gasto Extra', 'Outras',
];

const REVENUE_META: Record<string, { icon: string; color: string; bg: string }> = {
    'Vendas Diretas': { icon: '🛒', color: 'text-green-700', bg: 'bg-green-50' },
    'iFood': { icon: '🍕', color: 'text-red-600', bg: 'bg-red-50' },
    'AiqFome': { icon: '🍔', color: 'text-orange-600', bg: 'bg-orange-50' },
    'Vokere': { icon: '📱', color: 'text-blue-600', bg: 'bg-blue-50' },
    'Extras': { icon: '✨', color: 'text-purple-600', bg: 'bg-purple-50' },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');
const fmt = (v: number) => (v || 0).toFixed(2).replace('.', ',');
const daysInMonth = (y: number, m: number) => new Date(y, m, 0).getDate();

async function fetchAllDays<T>(
    year: number, month: number,
    fetcher: (date: string) => Promise<T[]>,
): Promise<T[]> {
    const days = daysInMonth(year, month);
    const dates = Array.from({ length: days }, (_, i) =>
        `${year}-${pad(month)}-${pad(i + 1)}`
    );
    // Fetch in batches of 8 to avoid overwhelming the API
    const all: T[] = [];
    for (let i = 0; i < dates.length; i += 8) {
        const batch = dates.slice(i, i + 8);
        const results = await Promise.all(batch.map(d => fetcher(d).catch(() => [] as T[])));
        results.forEach(r => all.push(...(r || [])));
    }
    return all;
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function FinanceiroTab() {
    const now = new Date();
    const [year, setYear] = useState(now.getFullYear());
    const [month, setMonth] = useState(now.getMonth() + 1);

    const [summary, setSummary] = useState<any>(null);
    const [daily, setDaily] = useState<any[]>([]);
    const [cashEntries, setCashEntries] = useState<any[]>([]);
    const [orders, setOrders] = useState<any[]>([]);
    const [expenses, setExpenses] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingPhase, setLoadingPhase] = useState('');

    const chartRef = useRef<HTMLCanvasElement>(null);

    const startDate = `${year}-${pad(month)}-01`;
    const endDate = `${year}-${pad(month)}-${daysInMonth(year, month)}`;

    // ── Load ────────────────────────────────────────────────────────────────────

    const load = useCallback(async () => {
        setLoading(true);
        try {
            // Phase 1: Summary, daily and expenses (fast)
            setLoadingPhase('Carregando resumo...');
            const [s, d, exp] = await Promise.all([
                api.getReportSummary(startDate, endDate).catch(() => null),
                api.getReportDaily(startDate, endDate).catch(() => []),
                api.getExpenses().catch(() => []),
            ]);
            setSummary(s);
            setDaily(d || []);
            setExpenses(exp || []);

            // Phase 2: Cash entries (all days)
            setLoadingPhase('Buscando lançamentos...');
            const entries = await fetchAllDays(year, month, (date) =>
                api.getCashEntries({ date })
            );
            setCashEntries(entries);

            // Phase 3: Orders (all days) — for payment method breakdown
            setLoadingPhase('Consolidando pedidos...');
            const ords = await fetchAllDays(year, month, (date) =>
                api.getOrders({ date }).catch(() => [])
            );
            setOrders(ords);

        } catch (e) {
            console.error('Erro ao carregar dados financeiros:', e);
        } finally {
            setLoading(false);
            setLoadingPhase('');
        }
    }, [year, month]);

    useEffect(() => { load(); }, [load]);

    // ── Month navigation ─────────────────────────────────────────────────────────

    const prevMonth = () => {
        if (month === 1) { setMonth(12); setYear(y => y - 1); }
        else setMonth(m => m - 1);
    };
    const nextMonth = () => {
        if (year === now.getFullYear() && month === now.getMonth() + 1) return;
        if (month === 12) { setMonth(1); setYear(y => y + 1); }
        else setMonth(m => m + 1);
    };
    const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1;

    // ── Chart ───────────────────────────────────────────────────────────────────

    useEffect(() => {
        if (!daily.length || !chartRef.current) return;
        const canvas = chartRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = window.devicePixelRatio || 1;
        const cw = canvas.offsetWidth;
        const ch = 180;
        canvas.width = cw * dpr;
        canvas.height = ch * dpr;
        canvas.style.height = `${ch}px`;
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, cw, ch);

        const maxVal = Math.max(...daily.map(d => Math.max(d.in || 0, d.out || 0)), 1);
        const pad20 = 30;
        const usableW = cw - pad20 * 2;
        const gap = usableW / daily.length;
        const barW = Math.min(28, gap * 0.7);

        daily.forEach((d, i) => {
            const cx = pad20 + i * gap + gap / 2;
            const inH = ((d.in || 0) / maxVal) * (ch - 40);
            const outH = ((d.out || 0) / maxVal) * (ch - 40);
            const base = ch - 24;

            // IN bar
            ctx.fillStyle = '#34d399';
            ctx.beginPath();
            ctx.roundRect(cx - barW / 2, base - inH, barW * 0.48, inH, [3, 3, 0, 0]);
            ctx.fill();

            // OUT bar
            ctx.fillStyle = '#fb7185';
            ctx.beginPath();
            ctx.roundRect(cx - barW / 2 + barW * 0.52, base - outH, barW * 0.48, outH, [3, 3, 0, 0]);
            ctx.fill();

            // Day label (every 3rd or so)
            const step = daily.length <= 10 ? 1 : daily.length <= 20 ? 2 : 3;
            if (i % step === 0) {
                ctx.fillStyle = '#9ca3af';
                ctx.font = '9px system-ui, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(d.date?.slice(8) || '', cx, ch - 6);
            }
        });

        // Y-axis max label
        ctx.fillStyle = '#d1d5db';
        ctx.font = '9px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`R$${(maxVal / 1000).toFixed(1)}k`, 2, 14);
    }, [daily]);

    // ── Data processing ──────────────────────────────────────────────────────────

    const inEntries = cashEntries.filter(e => e.type === 'IN');
    const outEntries = cashEntries.filter(e => e.type === 'OUT');

    // Revenue: group by platform from cash IN entries
    const revenueByPlatform = inEntries.reduce((acc: Record<string, number>, e) => {
        const src = detectPlatform(e.description || '', e.category || '');
        acc[src] = (acc[src] || 0) + (e.amount || 0);
        return acc;
    }, {});

    // Supplement: if cash entries are empty but orders exist, count delivered orders
    const deliveredOrders = orders.filter(o => o.status?.toUpperCase() === 'DELIVERED');
    if (inEntries.length === 0 && deliveredOrders.length > 0) {
        deliveredOrders.forEach(o => {
            revenueByPlatform['Vendas Diretas'] =
                (revenueByPlatform['Vendas Diretas'] || 0) +
                (o.amount || (o.amount_cents || 0) / 100);
        });
    }

    // Revenue by payment method — prefer orders data (more accurate)
    const revenueByPayment: Record<string, number> = {};
    if (deliveredOrders.length > 0) {
        deliveredOrders.forEach(o => {
            const pm = o.payment_method || 'Outros';
            revenueByPayment[pm] = (revenueByPayment[pm] || 0) + (o.amount || (o.amount_cents || 0) / 100);
        });
    } else {
        inEntries.forEach(e => {
            const pm = e.payment_method || 'Outros';
            revenueByPayment[pm] = (revenueByPayment[pm] || 0) + (e.amount || 0);
        });
    }

    // Expenses: from cash OUT entries (by category)
    const expenseMap: Record<string, number> = {};

    outEntries.forEach(e => {
        const cat = CASH_CATEGORY_TO_EXPENSE[e.category] || 'Outras';
        expenseMap[cat] = (expenseMap[cat] || 0) + (e.amount || 0);
    });

    // Add paid fixed expenses (DespesasTab) that were paid this month
    expenses
        .filter(e => {
            if (!e.is_paid || !e.paid_at) return false;
            try {
                const pd = new Date(e.paid_at);
                return pd.getFullYear() === year && (pd.getMonth() + 1) === month;
            } catch { return false; }
        })
        .forEach(exp => {
            const cat = detectExpenseCat(exp.description || '');
            expenseMap[cat] = (expenseMap[cat] || 0) + (exp.amount || 0);
        });

    // Build ordered expense rows
    const expenseRows = EXPENSE_ORDER
        .map(label => ({ label, value: expenseMap[label] || 0 }))
        .filter(r => r.value > 0);
    // Append any extra categories not in the order
    Object.entries(expenseMap)
        .filter(([cat]) => !EXPENSE_ORDER.includes(cat) && cat !== 'Despesas Fixas')
        .forEach(([cat, val]) => expenseRows.push({ label: cat, value: val }));

    // Summary totals — prefer backend summary, fall back to local sum
    const totalIn = (summary?.revenue ?? summary?.total_in)
        || Object.values(revenueByPlatform).reduce((s, v) => s + v, 0);
    const totalOut = (summary?.expenses ?? summary?.total_out)
        || outEntries.reduce((s, e) => s + (e.amount || 0), 0);
    const profit = totalIn - totalOut;
    const orderCount = summary?.orders ?? summary?.total_orders ?? deliveredOrders.length;

    // Pending expenses for this month
    const pendingThisMonth = expenses.filter(e => {
        if (e.is_paid) return false;
        if (e.type === 'FIXED') return true;
        if (!e.due_date) return false;
        try {
            const dd = new Date(e.due_date);
            return dd.getFullYear() === year && (dd.getMonth() + 1) === month;
        } catch { return false; }
    });
    const pendingTotal = pendingThisMonth.reduce((s, e) => s + (e.amount || 0), 0);

    const totalPayments = Object.values(revenueByPayment).reduce((s, v) => s + v, 0);
    const revenueTotal = Object.values(revenueByPlatform).reduce((s, v) => s + v, 0);

    // ── Render ───────────────────────────────────────────────────────────────────

    return (
        <div className="space-y-6">

            {/* ── Header ─────────────────────────────────────────────────────────── */}
            <div className="flex items-center justify-between flex-wrap gap-3">
                <h2 className="text-2xl font-extrabold text-gray-800 flex items-center gap-2">
                    <DollarSign className="text-pink-500" /> Financeiro
                </h2>
                <div className="flex items-center gap-3">
                    {/* Month Navigator */}
                    <div className="flex items-center gap-1 bg-white border border-gray-200 rounded-xl px-2 py-2 shadow-sm">
                        <button onClick={prevMonth}
                            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-pink-50 text-gray-400 hover:text-pink-500 transition-colors">
                            <ChevronLeft size={16} />
                        </button>
                        <span className="font-bold text-gray-800 text-sm min-w-[130px] text-center select-none">
                            {MONTHS_PT[month - 1]} {year}
                        </span>
                        <button onClick={nextMonth}
                            className={`w-7 h-7 flex items-center justify-center rounded-lg transition-colors ${isCurrentMonth
                                    ? 'text-gray-200 cursor-not-allowed'
                                    : 'text-gray-400 hover:bg-pink-50 hover:text-pink-500'
                                }`}>
                            <ChevronRight size={16} />
                        </button>
                    </div>
                    <button onClick={load} disabled={loading}
                        className="flex items-center gap-1.5 bg-pink-50 text-pink-600 px-3 py-2 rounded-xl text-sm font-bold hover:bg-pink-100 transition-colors disabled:opacity-50">
                        <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                        Atualizar
                    </button>
                </div>
            </div>

            {/* ── Loading ─────────────────────────────────────────────────────────── */}
            {loading ? (
                <div className="flex flex-col items-center justify-center py-24 gap-4">
                    <div className="relative w-14 h-14">
                        <div className="animate-spin w-14 h-14 border-4 border-pink-200 border-t-pink-500 rounded-full" />
                        <DollarSign size={20} className="text-pink-500 absolute inset-0 m-auto" />
                    </div>
                    <p className="text-sm text-gray-400 font-medium">{loadingPhase}</p>
                </div>
            ) : (
                <>

                    {/* ── KPI Cards ─────────────────────────────────────────────────── */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="bg-gradient-to-br from-green-50 to-emerald-50 border border-green-200 rounded-2xl p-4">
                            <div className="flex items-center gap-2 text-green-600 mb-2">
                                <TrendingUp size={16} />
                                <span className="text-xs font-bold uppercase tracking-wide">Receita</span>
                            </div>
                            <p className="text-2xl font-black text-green-700">R$ {fmt(totalIn)}</p>
                            <p className="text-xs text-green-500 mt-1">{MONTHS_PT[month - 1]}</p>
                        </div>

                        <div className="bg-gradient-to-br from-red-50 to-rose-50 border border-red-200 rounded-2xl p-4">
                            <div className="flex items-center gap-2 text-red-500 mb-2">
                                <TrendingDown size={16} />
                                <span className="text-xs font-bold uppercase tracking-wide">Despesas</span>
                            </div>
                            <p className="text-2xl font-black text-red-600">R$ {fmt(totalOut)}</p>
                            <p className="text-xs text-red-400 mt-1">
                                {totalIn > 0 ? Math.round((totalOut / totalIn) * 100) : 0}% da receita
                            </p>
                        </div>

                        <div className={`border rounded-2xl p-4 ${profit >= 0
                                ? 'bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-200'
                                : 'bg-gradient-to-br from-orange-50 to-amber-50 border-orange-200'
                            }`}>
                            <div className={`flex items-center gap-2 mb-2 ${profit >= 0 ? 'text-blue-600' : 'text-orange-500'}`}>
                                <DollarSign size={16} />
                                <span className="text-xs font-bold uppercase tracking-wide">
                                    {profit >= 0 ? 'Lucro' : 'Prejuízo'}
                                </span>
                            </div>
                            <p className={`text-2xl font-black ${profit >= 0 ? 'text-blue-700' : 'text-orange-600'}`}>
                                {profit < 0 ? '-' : ''}R$ {fmt(Math.abs(profit))}
                            </p>
                            {totalIn > 0 && (
                                <p className={`text-xs mt-1 ${profit >= 0 ? 'text-blue-400' : 'text-orange-400'}`}>
                                    Margem: {((profit / totalIn) * 100).toFixed(1)}%
                                </p>
                            )}
                        </div>

                        <div className="bg-gradient-to-br from-pink-50 to-fuchsia-50 border border-pink-200 rounded-2xl p-4">
                            <div className="flex items-center gap-2 text-pink-600 mb-2">
                                <ShoppingBag size={16} />
                                <span className="text-xs font-bold uppercase tracking-wide">Pedidos</span>
                            </div>
                            <p className="text-2xl font-black text-pink-700">{orderCount}</p>
                            {orderCount > 0 && totalIn > 0 && (
                                <p className="text-xs text-pink-400 mt-1">
                                    Ticket médio R$ {fmt(totalIn / orderCount)}
                                </p>
                            )}
                        </div>
                    </div>

                    {/* ── Pending expenses alert ───────────────────────────────────── */}
                    {pendingThisMonth.length > 0 && (
                        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 flex items-start gap-3">
                            <AlertTriangle className="text-yellow-500 shrink-0 mt-0.5" size={18} />
                            <div className="flex-1 min-w-0">
                                <p className="font-bold text-yellow-700 text-sm">
                                    {pendingThisMonth.length} despesa{pendingThisMonth.length > 1 ? 's' : ''} pendente{pendingThisMonth.length > 1 ? 's' : ''} este mês
                                    — <span className="text-yellow-900">R$ {fmt(pendingTotal)}</span>
                                </p>
                                <p className="text-xs text-yellow-600 mt-0.5 truncate">
                                    {pendingThisMonth.map(e => e.description).join(' • ')}
                                </p>
                            </div>
                        </div>
                    )}

                    {/* ── Daily chart ─────────────────────────────────────────────── */}
                    {daily.length > 0 && (
                        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="font-bold text-gray-700 flex items-center gap-2 text-sm">
                                    <BarChart2 size={15} className="text-pink-500" />
                                    Faturamento Diário — {MONTHS_PT[month - 1]} {year}
                                </h3>
                                <div className="flex gap-4 text-xs font-medium text-gray-400">
                                    <span className="flex items-center gap-1.5">
                                        <span className="w-2.5 h-2.5 rounded bg-emerald-400 inline-block" /> Entradas
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                        <span className="w-2.5 h-2.5 rounded bg-rose-400 inline-block" /> Saídas
                                    </span>
                                </div>
                            </div>
                            <canvas ref={chartRef} className="w-full" />
                        </div>
                    )}

                    {/* ── Revenue vs Expenses breakdown ───────────────────────────── */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

                        {/* RECEITAS */}
                        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                            <div className="px-5 py-3.5 bg-gradient-to-r from-green-50 to-emerald-50 border-b border-green-100 flex items-center justify-between">
                                <h3 className="font-black text-green-700 flex items-center gap-2 text-sm uppercase tracking-wide">
                                    <TrendingUp size={15} /> Receitas — {MONTHS_PT[month - 1]}
                                </h3>
                                <span className="text-xs font-bold text-green-600 bg-green-100 px-2 py-0.5 rounded-full">
                                    R$ {fmt(revenueTotal || totalIn)}
                                </span>
                            </div>

                            <div className="p-4 space-y-1">
                                {Object.entries(REVENUE_META).map(([platform, meta]) => {
                                    const value = revenueByPlatform[platform] || 0;
                                    const pct = (revenueTotal || totalIn) > 0
                                        ? (value / (revenueTotal || totalIn)) * 100
                                        : 0;
                                    return (
                                        <div key={platform}>
                                            <div className="flex items-center justify-between py-2">
                                                <div className="flex items-center gap-2">
                                                    <span className={`w-7 h-7 rounded-lg ${meta.bg} flex items-center justify-center text-sm`}>
                                                        {meta.icon}
                                                    </span>
                                                    <span className="text-sm font-medium text-gray-700">{platform}</span>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    {pct > 0 && (
                                                        <span className="text-xs text-gray-400">{pct.toFixed(1)}%</span>
                                                    )}
                                                    <span className={`font-bold text-sm min-w-[90px] text-right ${value > 0 ? meta.color : 'text-gray-300'}`}>
                                                        R$ {fmt(value)}
                                                    </span>
                                                </div>
                                            </div>
                                            {value > 0 && (
                                                <div className="w-full bg-gray-100 rounded-full h-1 mb-1">
                                                    <div
                                                        className="h-1 rounded-full bg-green-400 transition-all"
                                                        style={{ width: `${pct}%` }}
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}

                                <div className="flex items-center justify-between pt-3 mt-2 border-t-2 border-green-100">
                                    <span className="font-black text-green-700 text-sm uppercase">Total Receita</span>
                                    <span className="font-black text-green-700 text-xl">R$ {fmt(revenueTotal || totalIn)}</span>
                                </div>
                            </div>
                        </div>

                        {/* DESPESAS */}
                        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                            <div className="px-5 py-3.5 bg-gradient-to-r from-red-50 to-rose-50 border-b border-red-100 flex items-center justify-between">
                                <h3 className="font-black text-red-600 flex items-center gap-2 text-sm uppercase tracking-wide">
                                    <TrendingDown size={15} /> Despesas — {MONTHS_PT[month - 1]}
                                </h3>
                                <span className="text-xs font-bold text-red-600 bg-red-100 px-2 py-0.5 rounded-full">
                                    R$ {fmt(totalOut)}
                                </span>
                            </div>

                            <div className="p-4 space-y-1">
                                {expenseRows.length === 0 ? (
                                    <div className="text-center py-10 text-gray-400">
                                        <Receipt size={32} className="mx-auto mb-2 opacity-30" />
                                        <p className="text-sm">Nenhuma despesa registrada</p>
                                        <p className="text-xs mt-1">Registre saídas no Caixa ou na aba Despesas</p>
                                    </div>
                                ) : (
                                    <>
                                        {expenseRows.map(row => {
                                            const pct = totalOut > 0 ? (row.value / totalOut) * 100 : 0;
                                            return (
                                                <div key={row.label}>
                                                    <div className="flex items-center justify-between py-2">
                                                        <span className="text-sm font-medium text-gray-700">{row.label}</span>
                                                        <div className="flex items-center gap-3">
                                                            {pct > 0 && (
                                                                <span className="text-xs text-gray-400">{pct.toFixed(1)}%</span>
                                                            )}
                                                            <span className="font-bold text-sm text-red-600 min-w-[90px] text-right">
                                                                R$ {fmt(row.value)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <div className="w-full bg-gray-100 rounded-full h-1 mb-1">
                                                        <div
                                                            className="h-1 rounded-full bg-red-300 transition-all"
                                                            style={{ width: `${pct}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </>
                                )}

                                <div className="flex items-center justify-between pt-3 mt-2 border-t-2 border-red-100">
                                    <span className="font-black text-red-600 text-sm uppercase">Total Despesas</span>
                                    <span className="font-black text-red-600 text-xl">R$ {fmt(totalOut)}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ── Payment method breakdown ─────────────────────────────────── */}
                    {Object.keys(revenueByPayment).length > 0 && (
                        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                            <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
                                <h3 className="font-bold text-gray-700 flex items-center gap-2 text-sm">
                                    <CreditCard size={15} className="text-pink-500" />
                                    Receita por Forma de Pagamento
                                </h3>
                                <span className="text-xs text-gray-400">
                                    {deliveredOrders.length > 0
                                        ? `${deliveredOrders.length} pedidos entregues`
                                        : `${inEntries.length} lançamentos`}
                                </span>
                            </div>

                            <div className="p-5">
                                <div className="space-y-4">
                                    {Object.entries(revenueByPayment)
                                        .sort(([, a], [, b]) => b - a)
                                        .map(([pm, amount]) => {
                                            const pct = totalPayments > 0 ? (amount / totalPayments) * 100 : 0;
                                            const color = PAYMENT_COLORS[pm] || PAYMENT_COLORS['Outros'];
                                            const count = deliveredOrders.filter(o => (o.payment_method || 'Outros') === pm).length;
                                            return (
                                                <div key={pm}>
                                                    <div className="flex items-center justify-between mb-1.5">
                                                        <div className="flex items-center gap-2">
                                                            <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
                                                            <span className="text-sm font-medium text-gray-700">{pm}</span>
                                                            {count > 0 && (
                                                                <span className="text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-full">
                                                                    {count} pedido{count !== 1 ? 's' : ''}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-3">
                                                            <span className="text-xs font-bold text-gray-400">{pct.toFixed(1)}%</span>
                                                            <span className="font-black text-sm text-gray-800 min-w-[90px] text-right">
                                                                R$ {fmt(amount)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <div className="w-full bg-gray-100 rounded-full h-2.5">
                                                        <div
                                                            className="h-2.5 rounded-full transition-all"
                                                            style={{ width: `${pct}%`, backgroundColor: color }}
                                                        />
                                                    </div>
                                                </div>
                                            );
                                        })}
                                </div>

                                {/* Total row */}
                                <div className="flex items-center justify-between mt-5 pt-4 border-t border-gray-100">
                                    <span className="font-bold text-gray-600 text-sm">Total recebido</span>
                                    <span className="font-black text-gray-800 text-lg">R$ {fmt(totalPayments)}</span>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ── P&L Summary ──────────────────────────────────────────────── */}
                    <div className={`rounded-2xl border p-5 ${profit >= 0
                            ? 'bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200'
                            : 'bg-gradient-to-r from-orange-50 to-amber-50 border-orange-200'
                        }`}>
                        <div className="flex items-center justify-between flex-wrap gap-4">
                            <div>
                                <p className={`font-black text-lg ${profit >= 0 ? 'text-blue-800' : 'text-orange-800'}`}>
                                    {profit >= 0 ? '✅' : '⚠️'} {profit >= 0 ? 'Lucro' : 'Prejuízo'} em {MONTHS_PT[month - 1]} {year}
                                </p>
                                <p className="text-sm text-gray-500 mt-1">
                                    Receita <strong>R$ {fmt(totalIn)}</strong>  −  Despesas <strong>R$ {fmt(totalOut)}</strong>
                                </p>
                                {totalIn > 0 && (
                                    <div className="mt-3 flex items-center gap-3">
                                        <div className="flex-1 bg-white/60 rounded-full h-2 min-w-[140px]">
                                            <div
                                                className={`h-2 rounded-full transition-all ${profit >= 0 ? 'bg-blue-500' : 'bg-orange-500'}`}
                                                style={{ width: `${Math.min(100, totalOut > 0 ? (totalIn / totalOut) * 100 : 100)}%` }}
                                            />
                                        </div>
                                        <span className="text-xs text-gray-500 whitespace-nowrap">
                                            {totalOut > 0 ? Math.round((totalIn / totalOut) * 100) : 100}% da despesa coberta
                                        </span>
                                    </div>
                                )}
                            </div>
                            <div className="text-right">
                                <p className={`text-4xl font-black ${profit >= 0 ? 'text-blue-700' : 'text-orange-600'}`}>
                                    {profit < 0 ? '−' : '+'}R$ {fmt(Math.abs(profit))}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* ── Stock value hint ─────────────────────────────────────────── */}
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 flex items-center gap-3 text-sm text-gray-500">
                        <Package size={16} className="text-gray-400 shrink-0" />
                        <span>
                            O valor do estoque <strong>não</strong> está incluído nas despesas acima.
                            Para ver o custo total em estoque, acesse a aba <strong>Estoque</strong>.
                        </span>
                    </div>

                </>
            )}
        </div>
    );
}