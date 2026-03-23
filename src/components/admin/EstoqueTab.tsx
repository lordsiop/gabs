import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { Package, AlertTriangle, Plus, Save, X, RefreshCw } from 'lucide-react';

export default function EstoqueTab() {
  const [items, setItems] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', unit: 'un', quantity: '0', min_quantity: '0', cost_price: '0', category: '' });
  const [editId, setEditId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try { setItems(await api.getStock()); } finally { if (showSpinner) setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!form.name) return alert('Informe o nome do produto');
    await api.saveStockItem({ ...(editId ? { id: editId } : {}), ...form });
    setShowForm(false);
    setEditId(null);
    setForm({ name: '', unit: 'un', quantity: '0', min_quantity: '0', cost_price: '0', category: '' });
    load(false);
  };

  const editItem = (item: any) => {
    setForm({
      name: item.name,
      unit: item.unit || 'un',
      quantity: String(item.quantity),
      min_quantity: String(item.min_quantity || 0),
      cost_price: String((item.cost_price || 0) / 100),
      category: item.category || '',
    });
    setEditId(item.id);
    setShowForm(true);
  };

  const updateQty = async (item: any, delta: number) => {
    const newQty = Math.max(0, (parseFloat(item.quantity) + delta));
    await api.saveStockItem({ ...item, quantity: newQty, cost_price: (item.cost_price || 0) / 100 });
    load(false);
  };

  // Group by category
  const grouped = items.reduce((acc: Record<string, any[]>, item) => {
    const cat = item.category || 'Sem categoria';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(item);
    return acc;
  }, {});

  const lowStock = items.filter(i => parseFloat(i.quantity) <= parseFloat(i.min_quantity) && parseFloat(i.min_quantity) > 0);
  const totalValue = items.reduce((s, i) => s + ((i.cost_price || 0) / 100) * parseFloat(i.quantity || '0'), 0);
  const fmt = (v: number) => v.toFixed(2).replace('.', ',');

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <h2 className="text-2xl font-extrabold text-gray-800 flex items-center gap-2">
          <Package className="text-pink-500" /> Estoque
        </h2>
        <div className="flex items-center gap-2">
          <button onClick={load} className="bg-pink-50 text-pink-600 px-3 py-2 rounded-xl text-sm font-bold hover:bg-pink-100">
            <RefreshCw size={15} />
          </button>
          <button
            onClick={() => { setShowForm(true); setEditId(null); setForm({ name: '', unit: 'un', quantity: '0', min_quantity: '0', cost_price: '0', category: '' }); }}
            className="bg-pink-500 text-white px-4 py-2 rounded-xl font-bold text-sm hover:bg-pink-600 transition-colors flex items-center gap-2"
          >
            <Plus size={16} /> Novo Item
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6">
        <div className="bg-pink-50 border border-pink-200 rounded-xl p-3">
          <p className="text-xs text-pink-600 font-bold mb-1">📦 Itens Cadastrados</p>
          <p className="text-2xl font-black text-pink-700">{items.length}</p>
        </div>
        <div className={`border rounded-xl p-3 ${lowStock.length > 0 ? 'bg-orange-50 border-orange-200' : 'bg-green-50 border-green-200'}`}>
          <p className={`text-xs font-bold mb-1 ${lowStock.length > 0 ? 'text-orange-600' : 'text-green-600'}`}>
            ⚠️ Estoque Baixo
          </p>
          <p className={`text-2xl font-black ${lowStock.length > 0 ? 'text-orange-700' : 'text-green-700'}`}>
            {lowStock.length}
          </p>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
          <p className="text-xs text-blue-600 font-bold mb-1">💰 Valor em Estoque</p>
          <p className="text-xl font-black text-blue-700">R$ {fmt(totalValue)}</p>
        </div>
      </div>

      {lowStock.length > 0 && (
        <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 mb-6 flex items-start gap-3">
          <AlertTriangle className="text-orange-500 shrink-0 mt-0.5" size={20} />
          <div>
            <p className="font-bold text-orange-700">⚠️ Estoque baixo ({lowStock.length} item{lowStock.length > 1 ? 's' : ''})</p>
            <p className="text-sm text-orange-600">{lowStock.map(i => i.name).join(' · ')}</p>
          </div>
        </div>
      )}

      {/* Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold text-gray-800">{editId ? 'Editar Item' : 'Novo Item de Estoque'}</h3>
              <button onClick={() => setShowForm(false)}><X size={20} className="text-gray-400" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Nome do produto/ingrediente *</label>
                <input
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  placeholder="Ex: Leite condensado, Geladinho tradicional..."
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Categoria</label>
                <input
                  value={form.category}
                  onChange={e => setForm({ ...form, category: e.target.value })}
                  placeholder="Ex: Ingredientes, Embalagens, Produto Pronto..."
                  list="category-options"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none"
                />
                <datalist id="category-options">
                  <option value="Produto Pronto" />
                  <option value="Ingredientes" />
                  <option value="Embalagens" />
                  <option value="Produção" />
                  <option value="Outros" />
                </datalist>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Quantidade</label>
                  <input
                    type="number"
                    value={form.quantity}
                    onChange={e => setForm({ ...form, quantity: e.target.value })}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Unidade</label>
                  <select
                    value={form.unit}
                    onChange={e => setForm({ ...form, unit: e.target.value })}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none"
                  >
                    {['un', 'kg', 'g', 'L', 'ml', 'cx', 'pc', 'dz', 'saco'].map(u => <option key={u}>{u}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Mínimo (alerta)</label>
                  <input
                    type="number"
                    value={form.min_quantity}
                    onChange={e => setForm({ ...form, min_quantity: e.target.value })}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Custo unitário (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.cost_price}
                    onChange={e => setForm({ ...form, cost_price: e.target.value })}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none"
                  />
                </div>
              </div>
            </div>
            <button
              onClick={save}
              className="mt-4 w-full bg-pink-500 text-white py-3 rounded-xl font-bold hover:bg-pink-600 transition-colors flex items-center justify-center gap-2"
            >
              <Save size={16} /> Salvar
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin w-8 h-8 border-4 border-pink-500 border-t-transparent rounded-full" />
        </div>
      ) : (
        <div className="space-y-6">
          {(Object.entries(grouped) as [string, any[]][]).map(([category, catItems]) => (
            <div key={category}>
              <h3 className="text-xs font-bold uppercase text-gray-400 mb-2">{category}</h3>
              <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      {['Item', 'Quantidade', 'Mínimo', 'Custo Un.', 'Valor Total', 'Ações'].map(h => (
                        <th key={h} className="text-left px-4 py-3 font-bold text-gray-500 text-xs uppercase">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {catItems.map(item => {
                      const isLow = parseFloat(item.quantity) <= parseFloat(item.min_quantity) && parseFloat(item.min_quantity) > 0;
                      const itemValue = ((item.cost_price || 0) / 100) * parseFloat(item.quantity || '0');
                      return (
                        <tr key={item.id} className={isLow ? 'bg-orange-50' : 'hover:bg-gray-50'}>
                          <td className="px-4 py-3">
                            <span className="font-medium text-gray-800">{item.name}</span>
                            {isLow && <span className="ml-2 text-xs text-orange-600 font-bold">⚠️ Baixo</span>}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => updateQty(item, -1)}
                                className="w-6 h-6 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center font-bold text-gray-600 text-xs"
                              >
                                −
                              </button>
                              <span className={`font-bold w-14 text-center ${isLow ? 'text-orange-600' : 'text-gray-800'}`}>
                                {item.quantity} {item.unit}
                              </span>
                              <button
                                onClick={() => updateQty(item, 1)}
                                className="w-6 h-6 rounded-full bg-pink-100 hover:bg-pink-200 flex items-center justify-center font-bold text-pink-600 text-xs"
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-gray-500 text-xs">
                            {item.min_quantity || 0} {item.unit}
                          </td>
                          <td className="px-4 py-3 text-gray-500 text-xs">
                            R$ {fmt((item.cost_price || 0) / 100)}
                          </td>
                          <td className="px-4 py-3 text-gray-700 font-medium text-xs">
                            R$ {fmt(itemValue)}
                          </td>
                          <td className="px-4 py-3">
                            <button
                              onClick={() => editItem(item)}
                              className="text-xs text-blue-600 font-bold hover:underline"
                            >
                              Editar
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}

          {items.length === 0 && (
            <div className="text-center py-16 text-gray-400">
              <Package size={48} className="mx-auto mb-4 opacity-30" />
              <p className="font-medium">Nenhum item no estoque</p>
              <p className="text-sm mt-1">Adicione ingredientes, embalagens e produtos prontos</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
