/**
 * LojaPage — unifica Estoque + Catálogo + Config
 */
import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import {
    Package, List, Settings, Plus, Save, X, RefreshCw,
    AlertTriangle, Trash2, Eye, EyeOff, Star, Image as ImageIcon,
    Store, CreditCard, Truck, ToggleLeft, ToggleRight, Gift,
    Loader2, CheckCircle,
} from 'lucide-react';

type View = 'estoque' | 'catalogo' | 'config';

const VIEWS_CFG: { id: View; label: string; icon: React.ElementType }[] = [
    { id: 'estoque', label: 'Estoque', icon: Package },
    { id: 'catalogo', label: 'Catálogo', icon: List },
    { id: 'config', label: 'Config', icon: Settings },
];

const fmt = (v: number) => (v || 0).toFixed(2).replace('.', ',');

// ─── View: Estoque ────────────────────────────────────────────────────────────

function ViewEstoque() {
    const [items, setItems] = useState<any[]>([]);
    const [showForm, setShowForm] = useState(false);
    const [editId, setEditId] = useState<string | null>(null);
    const [form, setForm] = useState({ name: '', unit: 'un', quantity: '0', min_quantity: '0', cost_price: '0', category: '' });
    const [loading, setLoading] = useState(true);

    const load = async (s = true) => {
        if (s) setLoading(true);
        try { setItems(await api.getStock()); } finally { if (s) setLoading(false); }
    };
    useEffect(() => { load(); }, []);

    const save = async () => {
        if (!form.name) return alert('Informe o nome do produto');
        await api.saveStockItem({ ...(editId ? { id: editId } : {}), ...form });
        setShowForm(false); setEditId(null);
        setForm({ name: '', unit: 'un', quantity: '0', min_quantity: '0', cost_price: '0', category: '' });
        load(false);
    };
    const editItem = (item: any) => {
        setForm({ name: item.name, unit: item.unit || 'un', quantity: String(item.quantity), min_quantity: String(item.min_quantity || 0), cost_price: String((item.cost_price || 0) / 100), category: item.category || '' });
        setEditId(item.id); setShowForm(true);
    };
    const updateQty = async (item: any, delta: number) => {
        await api.saveStockItem({ ...item, quantity: Math.max(0, parseFloat(item.quantity) + delta), cost_price: (item.cost_price || 0) / 100 });
        load(false);
    };

    const grouped = items.reduce((acc: Record<string, any[]>, item) => {
        const cat = item.category || 'Sem categoria';
        acc[cat] = acc[cat] || []; acc[cat].push(item); return acc;
    }, {});

    const lowStock = items.filter(i => parseFloat(i.quantity) <= parseFloat(i.min_quantity) && parseFloat(i.min_quantity) > 0);
    const totalValue = items.reduce((s, i) => s + ((i.cost_price || 0) / 100) * parseFloat(i.quantity || '0'), 0);

    return (
        <div>
            <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
                <div className="flex items-center gap-2">
                    <button onClick={() => load()} className="bg-pink-50 text-pink-600 px-3 py-2 rounded-xl text-sm font-bold hover:bg-pink-100"><RefreshCw size={15} /></button>
                    <button onClick={() => { setShowForm(true); setEditId(null); setForm({ name: '', unit: 'un', quantity: '0', min_quantity: '0', cost_price: '0', category: '' }) }} className="bg-pink-500 text-white px-4 py-2 rounded-xl font-bold text-sm hover:bg-pink-600 flex items-center gap-2"><Plus size={16} /> Novo Item</button>
                </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-5">
                <div className="bg-pink-50 border border-pink-200 rounded-xl p-3"><p className="text-xs text-pink-600 font-bold mb-1">📦 Itens</p><p className="text-2xl font-black text-pink-700">{items.length}</p></div>
                <div className={`border rounded-xl p-3 ${lowStock.length > 0 ? 'bg-orange-50 border-orange-200' : 'bg-green-50 border-green-200'}`}><p className={`text-xs font-bold mb-1 ${lowStock.length > 0 ? 'text-orange-600' : 'text-green-600'}`}>⚠️ Estoque Baixo</p><p className={`text-2xl font-black ${lowStock.length > 0 ? 'text-orange-700' : 'text-green-700'}`}>{lowStock.length}</p></div>
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-3"><p className="text-xs text-blue-600 font-bold mb-1">💰 Valor Total</p><p className="text-xl font-black text-blue-700">R$ {fmt(totalValue)}</p></div>
            </div>

            {lowStock.length > 0 && (
                <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 mb-5 flex items-start gap-3">
                    <AlertTriangle className="text-orange-500 shrink-0" size={20} />
                    <div><p className="font-bold text-orange-700">⚠️ Estoque baixo: {lowStock.map(i => i.name).join(' · ')}</p></div>
                </div>
            )}

            {showForm && (
                <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-md">
                        <div className="flex justify-between items-center mb-4"><h3 className="font-bold text-gray-800">{editId ? 'Editar' : 'Novo'} Item</h3><button onClick={() => setShowForm(false)}><X size={20} className="text-gray-400" /></button></div>
                        <div className="space-y-3">
                            <div><label className="block text-xs font-bold text-gray-600 mb-1">Nome *</label><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Ex: Leite condensado..." className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" /></div>
                            <div><label className="block text-xs font-bold text-gray-600 mb-1">Categoria</label><input value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} list="cat-opts" placeholder="Ex: Ingredientes..." className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" /><datalist id="cat-opts"><option value="Produto Pronto" /><option value="Ingredientes" /><option value="Embalagens" /><option value="Produção" /><option value="Outros" /></datalist></div>
                            <div className="grid grid-cols-2 gap-3">
                                <div><label className="block text-xs font-bold text-gray-600 mb-1">Quantidade</label><input type="number" value={form.quantity} onChange={e => setForm({ ...form, quantity: e.target.value })} className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" /></div>
                                <div><label className="block text-xs font-bold text-gray-600 mb-1">Unidade</label><select value={form.unit} onChange={e => setForm({ ...form, unit: e.target.value })} className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none">{['un', 'kg', 'g', 'L', 'ml', 'cx', 'pc', 'dz', 'saco'].map(u => <option key={u}>{u}</option>)}</select></div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div><label className="block text-xs font-bold text-gray-600 mb-1">Mínimo (alerta)</label><input type="number" value={form.min_quantity} onChange={e => setForm({ ...form, min_quantity: e.target.value })} className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" /></div>
                                <div><label className="block text-xs font-bold text-gray-600 mb-1">Custo unitário (R$)</label><input type="number" step="0.01" value={form.cost_price} onChange={e => setForm({ ...form, cost_price: e.target.value })} className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" /></div>
                            </div>
                        </div>
                        <button onClick={save} className="mt-4 w-full bg-pink-500 text-white py-3 rounded-xl font-bold hover:bg-pink-600 flex items-center justify-center gap-2"><Save size={16} /> Salvar</button>
                    </div>
                </div>
            )}

            {loading ? <div className="flex justify-center py-12"><div className="animate-spin w-8 h-8 border-4 border-pink-500 border-t-transparent rounded-full" /></div> : (
                <div className="space-y-6">
                    {(Object.entries(grouped) as [string, any[]][]).map(([cat, catItems]) => (
                        <div key={cat}>
                            <h3 className="text-xs font-bold uppercase text-gray-400 mb-2">{cat}</h3>
                            <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
                                <table className="w-full text-sm">
                                    <thead className="bg-gray-50 border-b border-gray-100"><tr>{['Item', 'Quantidade', 'Mínimo', 'Custo', 'Valor Total', ''].map(h => <th key={h} className="text-left px-4 py-3 font-bold text-gray-500 text-xs uppercase">{h}</th>)}</tr></thead>
                                    <tbody className="divide-y divide-gray-50">
                                        {catItems.map(item => {
                                            const isLow = parseFloat(item.quantity) <= parseFloat(item.min_quantity) && parseFloat(item.min_quantity) > 0;
                                            return (
                                                <tr key={item.id} className={isLow ? 'bg-orange-50' : 'hover:bg-gray-50'}>
                                                    <td className="px-4 py-3"><span className="font-medium text-gray-800">{item.name}</span>{isLow && <span className="ml-2 text-xs text-orange-600 font-bold">⚠️</span>}</td>
                                                    <td className="px-4 py-3"><div className="flex items-center gap-2"><button onClick={() => updateQty(item, -1)} className="w-6 h-6 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs font-bold flex items-center justify-center">−</button><span className={`font-bold w-14 text-center ${isLow ? 'text-orange-600' : 'text-gray-800'}`}>{item.quantity} {item.unit}</span><button onClick={() => updateQty(item, 1)} className="w-6 h-6 rounded-full bg-pink-100 hover:bg-pink-200 text-pink-600 text-xs font-bold flex items-center justify-center">+</button></div></td>
                                                    <td className="px-4 py-3 text-gray-500 text-xs">{item.min_quantity || 0} {item.unit}</td>
                                                    <td className="px-4 py-3 text-gray-500 text-xs">R$ {fmt((item.cost_price || 0) / 100)}</td>
                                                    <td className="px-4 py-3 text-gray-700 text-xs">R$ {fmt(((item.cost_price || 0) / 100) * parseFloat(item.quantity || '0'))}</td>
                                                    <td className="px-4 py-3"><button onClick={() => editItem(item)} className="text-xs text-blue-600 font-bold hover:underline">Editar</button></td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ))}
                    {items.length === 0 && <div className="text-center py-16 text-gray-400"><Package size={48} className="mx-auto mb-4 opacity-30" /><p className="font-medium">Nenhum item no estoque</p></div>}
                </div>
            )}
        </div>
    );
}

// ─── View: Catálogo ───────────────────────────────────────────────────────────

function ViewCatalogo() {
    const [catalog, setCatalog] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showNewCat, setShowNewCat] = useState(false);
    const [newCatName, setNewCatName] = useState('');
    const [newCatPrice, setNewCatPrice] = useState('');
    const [saving, setSaving] = useState(false);

    const load = async (silent = false) => {
        if (!silent) setLoading(true);
        try { setCatalog(await api.getCatalogAdmin()); } finally { if (!silent) setLoading(false); }
    };
    useEffect(() => { load(); }, []);

    const saveCategory = async (cat: any) => { await api.saveCategory({ id: cat.id, title: cat.title, price: cat.price }); load(true); };
    const deleteCategory = async (id: string) => { if (!confirm('Excluir esta categoria?')) return; await api.deleteCategory(id); load(); };
    const createCategory = async () => {
        if (!newCatName.trim()) return alert('Informe o nome');
        setSaving(true);
        try { await api.saveCategory({ title: newCatName.trim(), price: parseFloat(newCatPrice) || 0 }); setNewCatName(''); setNewCatPrice(''); setShowNewCat(false); load(true); }
        finally { setSaving(false); }
    };
    const addProduct = async (catId: string) => { await api.saveProduct({ category_id: catId, name: 'Novo Sabor', highlight: 0, available: 1 }); load(true); };
    const saveProduct = async (prod: any) => { await api.saveProduct({ id: prod.id, category_id: prod.category_id, name: prod.name, highlight: prod.highlight, available: prod.available ?? 1, image_url: prod.image_url }); load(true); };
    const toggleAvailability = async (prod: any) => { await api.saveProduct({ id: prod.id, category_id: prod.category_id, name: prod.name, highlight: prod.highlight, available: prod.available === 1 ? 0 : 1 }); load(true); };
    const toggleHighlight = async (prod: any) => { await api.saveProduct({ id: prod.id, category_id: prod.category_id, name: prod.name, highlight: prod.highlight === 1 ? 0 : 1, available: prod.available ?? 1 }); load(true); };
    const deleteProduct = async (id: string) => { if (!confirm('Excluir este sabor?')) return; await api.deleteProduct(id); load(); };
    const handleImageUpload = async (catId: string, prodId: string, file: File) => {
        try { const { url } = await api.uploadImage(file); const cat = catalog.find(c => c.id === catId); const prod = cat?.items.find((p: any) => p.id === prodId); if (prod) { await api.saveProduct({ ...prod, image_url: url }); load(true); } }
        catch { alert('Erro ao enviar imagem.'); }
    };
    const updateCat = (catId: string, field: string, val: any) => setCatalog(catalog.map(c => c.id === catId ? { ...c, [field]: val } : c));
    const updateProd = (catId: string, prodId: string, field: string, val: any) => setCatalog(catalog.map(c => c.id === catId ? { ...c, items: c.items.map((p: any) => p.id === prodId ? { ...p, [field]: val } : p) } : c));

    const totalProd = catalog.reduce((s, c) => s + (c.items?.length || 0), 0);
    const avail = catalog.reduce((s, c) => s + (c.items?.filter((p: any) => p.available !== 0).length || 0), 0);

    if (loading) return <div className="flex justify-center py-12"><div className="animate-spin w-8 h-8 border-4 border-pink-500 border-t-transparent rounded-full" /></div>;

    return (
        <div>
            <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                    <span className="bg-green-100 text-green-700 px-3 py-1 rounded-full font-bold text-sm">{avail} disponíveis</span>
                    {totalProd - avail > 0 && <span className="bg-red-100 text-red-600 px-3 py-1 rounded-full font-bold text-sm">{totalProd - avail} esgotados</span>}
                </div>
                <button onClick={() => setShowNewCat(true)} className="flex items-center gap-2 bg-pink-500 text-white px-4 py-2 rounded-xl font-bold text-sm hover:bg-pink-600"><Plus size={16} /> Nova Categoria</button>
            </div>

            {showNewCat && (
                <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm">
                        <div className="flex justify-between items-center mb-4"><h3 className="font-bold text-gray-800">Nova Categoria</h3><button onClick={() => setShowNewCat(false)}><X size={20} className="text-gray-400" /></button></div>
                        <div className="space-y-3">
                            <div><label className="block text-xs font-bold text-gray-600 mb-1">Nome *</label><input autoFocus value={newCatName} onChange={e => setNewCatName(e.target.value)} onKeyDown={e => e.key === 'Enter' && createCategory()} placeholder="Ex: Geladinho..." className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" /></div>
                            <div><label className="block text-xs font-bold text-gray-600 mb-1">Preço da Caixa (R$)</label><input type="number" step="0.01" value={newCatPrice} onChange={e => setNewCatPrice(e.target.value)} placeholder="0,00" className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" /></div>
                        </div>
                        <button onClick={createCategory} disabled={saving} className="mt-4 w-full bg-pink-500 text-white py-3 rounded-xl font-bold hover:bg-pink-600 disabled:opacity-50">{saving ? 'Salvando...' : 'Criar Categoria'}</button>
                    </div>
                </div>
            )}

            <div className="space-y-4">
                {catalog.map(cat => {
                    const catTotal = cat.items?.length || 0;
                    const catAvail = cat.items?.filter((p: any) => p.available !== 0).length || 0;
                    return (
                        <div key={cat.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                            <div className="p-4 border-b border-gray-100 flex items-center gap-3 flex-wrap">
                                <input value={cat.title} onChange={e => updateCat(cat.id, 'title', e.target.value)} className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm font-bold focus:ring-2 focus:ring-pink-500 outline-none min-w-32" />
                                <div className="flex items-center gap-2">
                                    <span className="text-xs text-gray-400">R$</span>
                                    <input type="number" step="0.01" value={cat.price} onChange={e => updateCat(cat.id, 'price', parseFloat(e.target.value))} className="w-24 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                                </div>
                                <button onClick={() => saveCategory(cat)} className="flex items-center gap-1.5 bg-gray-800 text-white px-4 py-2 rounded-xl font-bold text-sm hover:bg-gray-900"><Save size={14} /> Salvar</button>
                                <button onClick={() => deleteCategory(cat.id)} className="bg-red-50 text-red-500 w-10 h-10 rounded-xl flex items-center justify-center hover:bg-red-100"><Trash2 size={15} /></button>
                                <span className="text-xs text-gray-400">{catAvail}/{catTotal} disponíveis</span>
                            </div>
                            <div className="p-4">
                                <div className="flex items-center justify-between mb-3">
                                    <h4 className="text-xs font-bold text-gray-400 uppercase">Sabores ({catTotal})</h4>
                                    <button onClick={() => addProduct(cat.id)} className="text-xs bg-pink-50 text-pink-600 px-3 py-1.5 rounded-lg font-bold hover:bg-pink-100 flex items-center gap-1"><Plus size={13} /> Adicionar Sabor</button>
                                </div>
                                <div className="space-y-2">
                                    {(cat.items || []).map((prod: any) => {
                                        const isAvail = prod.available !== 0;
                                        return (
                                            <div key={prod.id} className={`flex items-center gap-3 rounded-xl p-3 border ${isAvail ? 'bg-gray-50 border-gray-100' : 'bg-red-50 border-red-100 opacity-75'}`}>
                                                <button onClick={() => toggleAvailability(prod)} className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center ${isAvail ? 'bg-green-100 text-green-600 hover:bg-red-100 hover:text-red-500' : 'bg-red-100 text-red-500 hover:bg-green-100 hover:text-green-600'}`}>{isAvail ? <Eye size={15} /> : <EyeOff size={15} />}</button>
                                                <div className="relative group/img shrink-0 w-10 h-10 bg-gray-100 rounded-lg overflow-hidden border border-gray-200 flex items-center justify-center">
                                                    {prod.image_url ? <img src={api.getImageUrl(prod.image_url)} alt="" className="w-full h-full object-cover" /> : <ImageIcon size={14} className="text-gray-400" />}
                                                    <label className="absolute inset-0 bg-black/50 text-white opacity-0 group-hover/img:opacity-100 flex items-center justify-center cursor-pointer transition-opacity"><Plus size={14} /><input type="file" accept="image/*" className="hidden" onChange={e => { if (e.target.files?.[0]) handleImageUpload(cat.id, prod.id, e.target.files[0]); }} /></label>
                                                </div>
                                                <input value={prod.name} onChange={e => updateProd(cat.id, prod.id, 'name', e.target.value)} className={`flex-1 border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none ${isAvail ? 'bg-white' : 'bg-red-50 line-through text-gray-400'}`} />
                                                {!isAvail && <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0">Esgotado</span>}
                                                <button onClick={() => toggleHighlight(prod)} className={`shrink-0 p-1.5 rounded-lg ${prod.highlight === 1 ? 'text-yellow-500 bg-yellow-50' : 'text-gray-300 hover:text-yellow-400'}`}><Star size={15} className={prod.highlight === 1 ? 'fill-yellow-500' : ''} /></button>
                                                <button onClick={() => saveProduct(prod)} className="text-xs text-blue-600 font-bold hover:underline shrink-0">Salvar</button>
                                                <button onClick={() => deleteProduct(prod.id)} className="text-red-400 hover:text-red-600 p-1 shrink-0"><Trash2 size={14} /></button>
                                            </div>
                                        );
                                    })}
                                    {cat.items?.length === 0 && <p className="text-center text-gray-400 text-sm py-4">Nenhum sabor. Clique em "Adicionar Sabor".</p>}
                                </div>
                            </div>
                        </div>
                    );
                })}
                {catalog.length === 0 && (
                    <div className="text-center py-16 text-gray-400"><List size={48} className="mx-auto mb-4 opacity-30" /><p className="font-medium">Nenhuma categoria</p><button onClick={() => setShowNewCat(true)} className="mt-4 inline-flex items-center gap-2 bg-pink-500 text-white px-6 py-2.5 rounded-xl font-bold text-sm hover:bg-pink-600"><Plus size={16} /> Criar primeira categoria</button></div>
                )}
            </div>
        </div>
    );
}

// ─── View: Config ─────────────────────────────────────────────────────────────

function Field({ label, hint, type = 'text', placeholder = '', value, onChange }: {
    label: string; hint?: string; type?: string; placeholder?: string; value: string; onChange: (v: string) => void;
}) {
    return (
        <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">{label}</label>
            {hint && <p className="text-xs text-gray-400 mb-1.5">{hint}</p>}
            <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
                className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
        </div>
    );
}

function ViewConfig() {
    const [settings, setSettings] = useState<Record<string, string>>({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        api.getSettings().then((s: any) => { setSettings(s || {}); setLoading(false); }).catch(() => setLoading(false));
    }, []);

    const update = (k: string, v: string) => { setSettings(p => ({ ...p, [k]: v })); setSaved(false); };
    const save = async () => {
        setSaving(true);
        try { await api.saveSettings(settings); setSaved(true); setTimeout(() => setSaved(false), 3000); }
        catch { alert('Erro ao salvar'); } finally { setSaving(false); }
    };

    const isOpen = settings.store_open !== '0';

    if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="animate-spin text-pink-500" size={32} /></div>;

    return (
        <div className="space-y-5">
            {/* Status */}
            <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                <div className="flex items-center justify-between">
                    <div><p className="font-bold text-gray-800">Status da loja</p><p className="text-xs text-gray-400 mt-0.5">Controla se clientes podem fazer pedidos</p></div>
                    <button onClick={() => update('store_open', isOpen ? '0' : '1')} className="flex items-center gap-2">
                        {isOpen ? <><ToggleRight size={36} className="text-green-500" /><span className="text-sm font-bold text-green-600">Aberta</span></> : <><ToggleLeft size={36} className="text-gray-400" /><span className="text-sm font-bold text-gray-400">Fechada</span></>}
                    </button>
                </div>
            </div>

            {/* Loja */}
            <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-2 text-pink-600 font-bold"><Store size={18} /> Dados da Loja</div>
                <Field label="Nome da loja" value={settings.store_name || ''} onChange={v => update('store_name', v)} placeholder="Gab's Doces" />
                <Field label="WhatsApp" value={settings.whatsapp || ''} onChange={v => update('whatsapp', v)} placeholder="11999999999" hint="Número sem +55" />
                <Field label="Telefone (opcional)" value={settings.phone || ''} onChange={v => update('phone', v)} placeholder="11999999999" />
            </div>

            {/* Fidelidade */}
            <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-2 text-pink-600 font-bold"><Gift size={18} /> Programa de Fidelidade</div>
                <Field label="Meta de pedidos" type="number" value={settings.loyalty_goal || ''} onChange={v => update('loyalty_goal', v)} placeholder="10" hint="Pedidos para ganhar o prêmio" />
                <Field label="Descrição do prêmio" value={settings.loyalty_gift_desc || ''} onChange={v => update('loyalty_gift_desc', v)} placeholder="1x Dindin Especial GRÁTIS" />
            </div>

            {/* PIX */}
            <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-2 text-green-600 font-bold"><CreditCard size={18} /> Configuração PIX</div>
                <Field label="Chave PIX" value={settings.pix_key || ''} onChange={v => update('pix_key', v)} placeholder="email@exemplo.com" hint="CNPJ, CPF, telefone, email ou aleatória" />
                <Field label="Nome do titular" value={settings.pix_name || ''} onChange={v => update('pix_name', v)} placeholder="GABRIELA SILVA" hint="Sem acentos" />
                <Field label="Cidade" value={settings.pix_city || ''} onChange={v => update('pix_city', v)} placeholder="SAO PAULO" hint="Sem acentos, maiúsculas" />
                <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-sm text-green-700">💡 Esses dados geram o QR Code PIX no checkout automaticamente.</div>
            </div>

            {/* Entrega */}
            <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-2 text-blue-600 font-bold"><Truck size={18} /> Configuração de Entrega</div>
                <div className="grid grid-cols-2 gap-4">
                    <Field label="Latitude" type="number" value={settings.store_lat || ''} onChange={v => update('store_lat', v)} placeholder="-8.1234" />
                    <Field label="Longitude" type="number" value={settings.store_lng || ''} onChange={v => update('store_lng', v)} placeholder="-34.9012" />
                </div>
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-700">📍 Abra o Google Maps, clique com botão direito no endereço e copie as coordenadas.</div>
                <div className="grid grid-cols-2 gap-4">
                    <Field label="Taxa base (R$)" type="number" value={settings.delivery_fee_base || ''} onChange={v => update('delivery_fee_base', v)} placeholder="5.00" />
                    <Field label="Raio máximo (km)" type="number" value={settings.delivery_radius_km || ''} onChange={v => update('delivery_radius_km', v)} placeholder="10" />
                </div>
                <Field label="Frete grátis acima de (R$)" type="number" value={settings.free_delivery_above || ''} onChange={v => update('free_delivery_above', v)} placeholder="80.00" hint="Deixe em branco para não oferecer" />
            </div>

            <button onClick={save} disabled={saving} className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold text-base transition-colors shadow-sm ${saved ? 'bg-green-500 text-white' : ' bg-pink-500 text-white hover:bg-pink-600'} disabled:opacity-60`}>
                {saving ? <><Loader2 size={18} className="animate-spin" /> Salvando...</> : saved ? <><CheckCircle size={18} /> Salvo!</> : <><Save size={18} /> Salvar configurações</>}
            </button>
        </div>
    );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export default function LojaPage({ initialView = 'estoque' }: { initialView?: View }) {
    const [view, setView] = useState<View>(initialView);

    return (
        <div>
            <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
                <h2 className="text-2xl font-extrabold text-gray-800 flex items-center gap-2">
                    {view === 'estoque' && <><Package className="text-pink-500" /> Estoque</>}
                    {view === 'catalogo' && <><List className="text-pink-500" /> Catálogo</>}
                    {view === 'config' && <><Settings className="text-pink-500" /> Config</>}
                </h2>
            </div>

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
            <div className={view === 'estoque' ? 'block' : 'hidden'}><ViewEstoque /></div>
            <div className={view === 'catalogo' ? 'block' : 'hidden'}><ViewCatalogo /></div>
            <div className={view === 'config' ? 'block' : 'hidden'}><ViewConfig /></div>
        </div>
    );
}