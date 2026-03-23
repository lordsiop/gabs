import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { Receipt, Plus, CheckCircle, AlertTriangle, X, Calendar } from 'lucide-react';

export default function DespesasTab() {
    const [expenses, setExpenses] = useState<any[]>([]);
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
        description: '', amount: '', type: 'FIXED', due_day: '', due_date: '', notes: '', is_paid: false, category: 'outros', customCategory: '',
    });
    const [loading, setLoading] = useState(true);

    const load = async () => {
        setLoading(true);
        try { setExpenses(await api.getExpenses()); } finally { setLoading(false); }
    };

    useEffect(() => { load(); }, []);

    const openNew = () => {
        setEditItem(null);
        setForm({ description: '', amount: '', type: 'FIXED', due_day: '', due_date: '', notes: '', is_paid: false, category: 'outros', customCategory: '' });
        setShowForm(true);
    };

    const openEdit = (e: any) => {
        setEditItem(e);
        const isStandard = CATEGORIES.some(c => c.value === e.category);
        setForm({
            description: e.description, 
            amount: String(e.amount || 0), 
            type: e.type,
            due_day: String(e.due_day || ''), 
            due_date: e.due_date || '', 
            notes: e.notes || '',
            is_paid: !!e.is_paid, 
            category: isStandard ? (e.category || 'outros') : 'outros',
            customCategory: isStandard ? '' : (e.category || ''),
        });
        setShowForm(true);
    };

    const save = async () => {
        if (!form.description || !form.amount) return alert('Preencha os campos obrigatórios.');
        const catValue = form.category === 'outros' && form.customCategory ? form.customCategory : form.category;
        await api.saveExpense({
            ...(editItem ? { id: editItem.id } : {}),
            ...form,
            category: catValue,
            paid_at: form.is_paid ? new Date().toISOString() : null,
        });
        setShowForm(false);
        load();
    };

    const markPaid = async (exp: any) => {
        const paidAt = new Date().toISOString().slice(0, 10);
        // 1. Mark expense as paid
        await api.saveExpense({
            id:          exp.id,
            description: exp.description,
            amount:      exp.amount,
            type:        exp.type,
            due_day:     exp.due_day,
            due_date:    exp.due_date,
            notes:       exp.notes,
            is_paid:     true,
            paid_at:     paidAt,
        });
        // 2. Create a cash OUT entry so Caixa reflects the payment
        await api.addCashEntry({
            type:        'OUT',
            description: `Despesa: ${exp.description}`,
            amount:      exp.amount,
            category:    'despesas',
            payment_method: 'PIX',
            date:        paidAt,
        });
        load();
    };

    const today = new Date().toISOString().slice(0, 10);
    const overdue = expenses.filter(e => !e.is_paid && e.due_date && e.due_date < today);
    const dueSoon = expenses.filter(e => !e.is_paid && e.due_date && e.due_date >= today &&
        e.due_date <= new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    const fmt = (v: number) => (v || 0).toFixed(2).replace('.', ',');

    return (
        <div>
            <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-extrabold text-gray-800 flex items-center gap-2">
                    <Receipt className="text-pink-500" /> Despesas
                </h2>
                <button onClick={openNew}
                    className="bg-pink-500 text-white px-4 py-2 rounded-xl font-bold text-sm hover:bg-pink-600 flex items-center gap-2">
                    <Plus size={16} /> Nova Despesa
                </button>
            </div>

            {/* Alerts */}
            {overdue.length > 0 && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-4 flex items-start gap-3">
                    <AlertTriangle className="text-red-500 shrink-0" size={20} />
                    <div>
                        <p className="font-bold text-red-700">🔴 {overdue.length} despesa{overdue.length > 1 ? 's' : ''} vencida{overdue.length > 1 ? 's' : ''}!</p>
                        <p className="text-sm text-red-600">{overdue.map(e => e.description).join(' • ')}</p>
                    </div>
                </div>
            )}
            {dueSoon.length > 0 && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 mb-4 flex items-start gap-3">
                    <Calendar className="text-yellow-600 shrink-0" size={20} />
                    <div>
                        <p className="font-bold text-yellow-700">⚠️ {dueSoon.length} despesa{dueSoon.length > 1 ? 's' : ''} vencem nos próximos 7 dias</p>
                        <p className="text-sm text-yellow-600">{dueSoon.map(e => `${e.description} (${e.due_date})`).join(' • ')}</p>
                    </div>
                </div>
            )}

            {/* Form Modal */}
            {showForm && (
                <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-md">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="font-bold text-gray-800">{editItem ? 'Editar Despesa' : 'Nova Despesa'}</h3>
                            <button onClick={() => setShowForm(false)}><X size={20} className="text-gray-400" /></button>
                        </div>
                        <div className="space-y-3">
                            <div>
                                <label className="block text-xs font-bold text-gray-600 mb-1">Descrição *</label>
                                <input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
                                    placeholder="Ex: Conta de luz, Aluguel..." className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-1">Valor (R$) *</label>
                                    <input type="number" step="0.01" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })}
                                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-1">Tipo</label>
                                    <select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}
                                        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none">
                                        <option value="FIXED">Fixa (mensal)</option>
                                        <option value="INSTALLMENT">A Prazo</option>
                                    </select>
                                </div>
                            </div>
                            {form.type === 'FIXED' && (
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-1">Dia do vencimento (1-31)</label>
                                    <input type="number" min="1" max="31" value={form.due_day} onChange={e => setForm({ ...form, due_day: e.target.value })}
                                        placeholder="Ex: 10 (vence dia 10 de cada mês)" className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                                </div>
                            )}
                            {form.type === 'INSTALLMENT' && (
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-1">Data de vencimento</label>
                                    <input type="date" value={form.due_date} onChange={e => setForm({ ...form, due_date: e.target.value })}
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
                                    placeholder="Ex: Talão de luz referência fev/25..." className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                            </div>
                            <label className="flex items-center gap-3 cursor-pointer">
                                <div className={`w-10 h-6 rounded-full transition-colors ${form.is_paid ? 'bg-green-500' : 'bg-gray-200'} relative`}>
                                    <span className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${form.is_paid ? 'translate-x-5' : 'translate-x-1'}`} />
                                </div>
                                <input type="checkbox" className="hidden" checked={form.is_paid} onChange={e => setForm({ ...form, is_paid: e.target.checked })} />
                                <span className="text-sm font-medium text-gray-700">Já pago</span>
                            </label>
                        </div>
                        <button onClick={save}
                            className="mt-4 w-full bg-pink-500 text-white py-3 rounded-xl font-bold hover:bg-pink-600 transition-colors">
                            Salvar Despesa
                        </button>
                    </div>
                </div>
            )}

            {/* List */}
            {loading ? (
                <div className="flex justify-center py-12"><div className="animate-spin w-8 h-8 border-4 border-pink-500 border-t-transparent rounded-full" /></div>
            ) : (
                <div className="space-y-3">
                    {['Não Pago', 'Pago'].map(group => {
                        const isPaidGroup = group === 'Pago';
                        const grouped = expenses.filter(e => !!e.is_paid === isPaidGroup);
                        if (grouped.length === 0) return null;
                        return (
                            <div key={group}>
                                <h3 className="text-xs font-bold uppercase text-gray-400 mb-2">{group}</h3>
                                {grouped.map(exp => {
                                    const isOverdue = !exp.is_paid && exp.due_date && exp.due_date < today;
                                    return (
                                        <div key={exp.id} className={`bg-white border rounded-xl p-4 flex items-center justify-between mb-2 ${isOverdue ? 'border-red-200 bg-red-50' : 'border-gray-100'}`}>
                                            <div>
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
                                                {exp.paid_at && <p className="text-xs text-green-600 mt-0.5">Pago em {new Date(exp.paid_at).toLocaleDateString('pt-BR')}</p>}
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <span className="font-black text-lg text-gray-800">R$ {fmt(exp.amount)}</span>
                                                {!exp.is_paid && (
                                                    <button onClick={() => markPaid(exp)}
                                                        className="bg-green-100 text-green-700 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-green-200 flex items-center gap-1">
                                                        <CheckCircle size={13} /> Pago
                                                    </button>
                                                )}
                                                <button onClick={() => openEdit(exp)}
                                                    className="text-xs text-blue-600 font-bold hover:underline">Editar</button>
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
            )}
        </div>
    );
}
