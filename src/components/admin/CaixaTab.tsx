import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { DollarSign, TrendingUp, TrendingDown, Plus, X } from 'lucide-react';

export default function CaixaTab() {
    const [entries, setEntries] = useState<any[]>([]);
    const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState({ type: 'IN', description: '', amount: '', category: 'vendas', payment_method: 'PIX', customCategory: '' });
    const [loading, setLoading] = useState(false);

    const load = async (showSpinner = true) => {
        if (showSpinner) setLoading(true);
        try { setEntries(await api.getCashEntries({ date })); } finally { if (showSpinner) setLoading(false); }
    };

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

    useEffect(() => { load(); }, [date]);

    const totalIn = entries.filter(e => e.type === 'IN').reduce((s, e) => s + (e.amount || 0), 0);
    const totalOut = entries.filter(e => e.type === 'OUT').reduce((s, e) => s + (e.amount || 0), 0);
    const balance = totalIn - totalOut;
    const fmt = (v: number) => v.toFixed(2).replace('.', ',');

    const addEntry = async () => {
        if (!form.description || !form.amount) return alert('Preencha todos os campos');
        const catValue = form.category === 'outros' && form.customCategory ? form.customCategory : form.category;
        await api.addCashEntry({ ...form, category: catValue, date });
        setShowForm(false);
        setForm({ type: 'IN', description: '', amount: '', category: 'vendas', payment_method: 'PIX', customCategory: '' });
        load(false);
    };

    return (
        <div>
            <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-extrabold text-gray-800 flex items-center gap-2">
                    <DollarSign className="text-pink-500" /> Caixa
                </h2>
                <div className="flex items-center gap-3">
                    <input type="date" value={date} onChange={e => setDate(e.target.value)}
                        className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                    <button onClick={() => setShowForm(true)}
                        className="bg-pink-500 text-white px-4 py-2 rounded-xl font-bold text-sm hover:bg-pink-600 flex items-center gap-2">
                        <Plus size={16} /> Lançamento
                    </button>
                </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-3 gap-4 mb-6">
                <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                    <div className="flex items-center gap-2 text-green-600 mb-1">
                        <TrendingUp size={18} /> <span className="text-xs font-bold uppercase">Entradas</span>
                    </div>
                    <p className="text-2xl font-black text-green-700">R$ {fmt(totalIn)}</p>
                </div>
                <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                    <div className="flex items-center gap-2 text-red-500 mb-1">
                        <TrendingDown size={18} /> <span className="text-xs font-bold uppercase">Saídas</span>
                    </div>
                    <p className="text-2xl font-black text-red-600">R$ {fmt(totalOut)}</p>
                </div>
                <div className={`${balance >= 0 ? 'bg-blue-50 border-blue-200' : 'bg-orange-50 border-orange-200'} border rounded-xl p-4`}>
                    <div className="flex items-center gap-2 text-blue-600 mb-1">
                        <DollarSign size={18} /> <span className="text-xs font-bold uppercase">Saldo</span>
                    </div>
                    <p className={`text-2xl font-black ${balance >= 0 ? 'text-blue-700' : 'text-orange-600'}`}>R$ {fmt(balance)}</p>
                </div>
            </div>

            {/* Add Entry Modal */}
            {showForm && (
                <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-md">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="font-bold text-gray-800">Novo Lançamento</h3>
                            <button onClick={() => setShowForm(false)}><X size={20} className="text-gray-400" /></button>
                        </div>
                        <div className="space-y-3">
                            <div className="grid grid-cols-2 gap-2">
                                <label className={`flex items-center gap-2 p-3 border-2 rounded-xl cursor-pointer ${form.type === 'OUT' ? 'border-red-500 bg-red-50' : 'border-gray-200'}`}>
                                    <input type="radio" value="OUT" checked={form.type === 'OUT'} onChange={e => setForm({ ...form, type: e.target.value, category: 'ingredientes' })} className="hidden" />
                                    <TrendingDown size={18} className={form.type === 'OUT' ? 'text-red-500' : 'text-gray-400'} />
                                    <span className="font-bold text-sm">Saída</span>
                                </label>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <label className={`flex items-center gap-2 p-3 border-2 rounded-xl cursor-pointer ${form.type === 'IN' ? 'border-green-500 bg-green-50' : 'border-gray-200'}`}>
                                    <input type="radio" value="IN" checked={form.type === 'IN'} onChange={e => setForm({ ...form, type: e.target.value, category: 'vendas' })} className="hidden" />
                                    <TrendingUp size={18} className={form.type === 'IN' ? 'text-green-600' : 'text-gray-400'} />
                                    <span className="font-bold text-sm">Entrada</span>
                                </label>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-600 mb-1">Descrição *</label>
                                <input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
                                    placeholder="Ex: Venda balcão, Compra ingredientes..." className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-1">Valor (R$) *</label>
                                    <input type="number" step="0.01" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })}
                                        placeholder="0,00" className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-1">Categoria</label>
                                    <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}
                                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none">
                                        {form.type === 'IN' ? (
                                            <option value="vendas">💰 Vendas</option>
                                        ) : (
                                            <>
                                                <option value="ingredientes">🧁 Ingredientes</option>
                                                <option value="embalagens">📦 Embalagens</option>
                                                <option value="adesivos">🏷️ Adesivos</option>
                                                <option value="receita_federal">🏛️ Receita Federal</option>
                                                <option value="transporte">🚗 Transporte</option>
                                                <option value="marketing">📣 Marketing</option>
                                                <option value="funcionarios">👥 Funcionários</option>
                                                <option value="gasto_pessoal">👤 Gasto Pessoal</option>
                                                <option value="outros">📋 Outros</option>
                                            </>
                                        )}
                                    </select>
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
                            <div>
                                <label className="block text-xs font-bold text-gray-600 mb-1">Forma de Pagamento</label>
                                <select value={form.payment_method} onChange={e => setForm({ ...form, payment_method: e.target.value })}
                                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none">
                                    {['PIX', 'Dinheiro', 'Cartão de Crédito', 'Cartão de Débito', 'Transferência'].map(p => <option key={p}>{p}</option>)}
                                </select>
                            </div>
                        </div>
                        <button onClick={addEntry}
                            className={`mt-4 w-full py-3 rounded-xl font-bold transition-colors ${form.type === 'IN' ? 'bg-green-500 hover:bg-green-600' : 'bg-red-500 hover:bg-red-600'} text-white`}>
                            {form.type === 'IN' ? '+ Registrar Entrada' : '− Registrar Saída'}
                        </button>
                    </div>
                </div>
            )}

            {/* Entries Table */}
            <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
                {loading ? (
                    <div className="flex justify-center py-12"><div className="animate-spin w-8 h-8 border-4 border-pink-500 border-t-transparent rounded-full" /></div>
                ) : (
                    <table className="w-full text-sm">
                        <thead className="bg-gray-50">
                            <tr>{['Tipo', 'Descrição', 'Categoria', 'Pagamento', 'Valor', 'Hora'].map(h => (
                                <th key={h} className="text-left px-4 py-3 font-bold text-gray-600 text-xs uppercase">{h}</th>
                            ))}</tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {entries.map(e => (
                                <tr key={e.id} className="hover:bg-gray-50">
                                    <td className="px-4 py-3">
                                        <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${e.type === 'IN' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                                            {e.type === 'IN' ? '↑ Entrada' : '↓ Saída'}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 font-medium text-gray-800">{e.description}</td>
                                    <td className="px-4 py-3 text-gray-500 font-medium">{getCatLabel(e.category)}</td>
                                    <td className="px-4 py-3 text-gray-500">{e.payment_method || '—'}</td>
                                    <td className={`px-4 py-3 font-bold ${e.type === 'IN' ? 'text-green-600' : 'text-red-500'}`}>
                                        {e.type === 'IN' ? '+' : '-'} R$ {fmt(e.amount || 0)}
                                    </td>
                                    <td className="px-4 py-3 text-gray-400 text-xs">
                                        {new Date(e.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                    </td>
                                </tr>
                            ))}
                            {entries.length === 0 && (
                                <tr><td colSpan={6} className="text-center py-12 text-gray-400">Nenhum lançamento para esta data</td></tr>
                            )}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}
