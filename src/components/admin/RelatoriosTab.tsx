import { useEffect, useState, useRef } from 'react';
import { api } from '../../services/api';
import { BarChart2, TrendingUp, TrendingDown, ShoppingBag, DollarSign } from 'lucide-react';

type Period = 'today' | 'week' | 'month';

function getDateRange(period: Period): { start: string; end: string } {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const today = fmt(now);

    if (period === 'today') return { start: today, end: today };
    if (period === 'week') {
        const d = new Date(now); d.setDate(now.getDate() - 6);
        return { start: fmt(d), end: today };
    }
    const d = new Date(now); d.setDate(1);
    return { start: fmt(d), end: today };
}

export default function RelatoriosTab() {
    const [period, setPeriod] = useState<Period>('week');
    const [summary, setSummary] = useState<any>(null);
    const [daily, setDaily] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const chartRef = useRef<HTMLCanvasElement>(null);

    const load = async () => {
        setLoading(true);
        const { start, end } = getDateRange(period);
        try {
            const [s, d] = await Promise.all([
                api.getReportSummary(start, end),
                api.getReportDaily(start, end),
            ]);
            setSummary(s);
            setDaily(d);
        } finally { setLoading(false); }
    };

    useEffect(() => { load(); }, [period]);

    // Draw bar chart on canvas
    useEffect(() => {
        if (!daily.length || !chartRef.current) return;
        const canvas = chartRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const w = canvas.width = canvas.offsetWidth;
        const h = canvas.height = 200;
        ctx.clearRect(0, 0, w, h);

        const maxVal = Math.max(...daily.map(d => d.in), 1);
        const barW = Math.min(40, (w - 40) / daily.length - 6);
        const gap = (w - 40) / daily.length;

        daily.forEach((d, i) => {
            const x = 20 + i * gap + gap / 2 - barW / 2;
            const barH = (d.in / maxVal) * (h - 40);
            const outH = (d.out / maxVal) * (h - 40);

            // IN bar
            ctx.fillStyle = '#10b981';
            ctx.beginPath();
            ctx.roundRect(x, h - 20 - barH, barW * 0.45, barH, 4);
            ctx.fill();

            // OUT bar
            ctx.fillStyle = '#f87171';
            ctx.beginPath();
            ctx.roundRect(x + barW * 0.5, h - 20 - outH, barW * 0.45, outH, 4);
            ctx.fill();

            // Date label
            ctx.fillStyle = '#9ca3af';
            ctx.font = '9px system-ui';
            ctx.textAlign = 'center';
            const label = d.date?.slice(5) || ''; // MM-DD
            ctx.fillText(label, x + barW / 2, h - 4);
        });
    }, [daily]);

    const fmt = (v: number) => (v || 0).toFixed(2).replace('.', ',');
    const periodLabels: Record<Period, string> = { today: 'Hoje', week: 'Últimos 7 dias', month: 'Este mês' };

    return (
        <div>
            <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-extrabold text-gray-800 flex items-center gap-2">
                    <BarChart2 className="text-pink-500" /> Relatórios de Fluxo
                </h2>
                <div className="flex bg-gray-100 rounded-xl p-1 gap-1">
                    {(['today', 'week', 'month'] as Period[]).map(p => (
                        <button key={p} onClick={() => setPeriod(p)}
                            className={`px-3 py-1.5 rounded-lg text-sm font-bold transition-all ${period === p ? 'bg-white shadow text-pink-600' : 'text-gray-500 hover:text-gray-700'}`}>
                            {periodLabels[p]}
                        </button>
                    ))}
                </div>
            </div>

            {loading ? (
                <div className="flex justify-center py-12"><div className="animate-spin w-8 h-8 border-4 border-pink-500 border-t-transparent rounded-full" /></div>
            ) : (
                <>
                    {/* KPI Cards */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                        {[
                            { icon: <TrendingUp size={20} />, label: 'Total entradas', value: `R$ ${fmt(summary?.revenue ?? summary?.total_in ?? 0)}`, color: 'text-green-600', bg: 'bg-green-50 border-green-200' },
                            { icon: <TrendingDown size={20} />, label: 'Total saídas', value: `R$ ${fmt(summary?.expenses ?? summary?.total_out ?? 0)}`, color: 'text-red-500', bg: 'bg-red-50 border-red-200' },
                            { icon: <DollarSign size={20} />, label: 'Lucro líquido', value: `R$ ${fmt(summary?.profit ?? summary?.balance ?? 0)}`, color: (summary?.profit ?? summary?.balance ?? 0) >= 0 ? 'text-blue-600' : 'text-orange-600', bg: 'bg-blue-50 border-blue-200' },
                            { icon: <ShoppingBag size={20} />, label: 'Pedidos', value: String(summary?.orders ?? summary?.total_orders ?? 0), color: 'text-pink-600', bg: 'bg-pink-50 border-pink-200' },
                        ].map((kpi, i) => (
                            <div key={i} className={`${kpi.bg} border rounded-xl p-4`}>
                                <div className={`flex items-center gap-2 ${kpi.color} mb-1`}>
                                    {kpi.icon}
                                    <span className="text-xs font-bold uppercase">{kpi.label}</span>
                                </div>
                                <p className={`text-2xl font-black ${kpi.color}`}>{kpi.value}</p>
                            </div>
                        ))}
                    </div>

                    {/* Chart */}
                    {daily.length > 0 && (
                        <div className="bg-white rounded-2xl border border-gray-100 p-6 mb-6 shadow-sm">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="font-bold text-gray-700">Entradas vs. Saídas por dia</h3>
                                <div className="flex gap-4 text-xs font-medium text-gray-500">
                                    <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-green-400 inline-block" /> Entradas</span>
                                    <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-red-400 inline-block" /> Saídas</span>
                                </div>
                            </div>
                            <canvas ref={chartRef} style={{ width: '100%', height: '200px' }} className="w-full" />
                        </div>
                    )}

                    {/* Daily Breakdown Table */}
                    {daily.length > 0 && (
                        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
                            <table className="w-full text-sm">
                                <thead className="bg-gray-50">
                                    <tr>{['Data', 'Entradas', 'Saídas', 'Saldo', 'Lançamentos'].map(h => (
                                        <th key={h} className="text-left px-4 py-3 font-bold text-gray-500 text-xs uppercase">{h}</th>
                                    ))}</tr>
                                </thead>
                                <tbody className="divide-y divide-gray-50">
                                    {daily.map((d, i) => (
                                        <tr key={i} className="hover:bg-gray-50">
                                            <td className="px-4 py-3 font-medium">{new Date(d.date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}</td>
                                            <td className="px-4 py-3 text-green-600 font-bold">R$ {fmt(d.in)}</td>
                                            <td className="px-4 py-3 text-red-500 font-bold">R$ {fmt(d.out)}</td>
                                            <td className={`px-4 py-3 font-bold ${d.balance >= 0 ? 'text-blue-600' : 'text-orange-500'}`}>R$ {fmt(d.balance)}</td>
                                            <td className="px-4 py-3 text-gray-400">{d.entries}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {daily.length === 0 && summary && (
                        <div className="text-center py-12 text-gray-400">
                            <BarChart2 size={48} className="mx-auto mb-3 opacity-30" />
                            <p>Nenhum lançamento neste período</p>
                        </div>
                    )}

                    {summary?.pending_expenses > 0 && (
                        <div className="mt-4 bg-yellow-50 border border-yellow-200 rounded-xl p-4 text-yellow-700">
                            <p className="font-bold">💡 Despesas a vencer neste período: <span className="text-yellow-900">R$ {fmt(summary.pending_expenses)}</span></p>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
