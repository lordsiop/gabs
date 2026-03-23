import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { List, Plus, Trash2, Save, Eye, EyeOff, Star, Tag, X, Loader2, Image as ImageIcon } from 'lucide-react';

export default function CatalogoTab() {
  const [catalog, setCatalog] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatPrice, setNewCatPrice] = useState('');
  const [savingCat, setSavingCat] = useState(false);

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      // Use admin endpoint — returns ALL products including unavailable ones
      setCatalog(await api.getCatalogAdmin());
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const saveCategory = async (cat: any) => {
    await api.saveCategory({ id: cat.id, title: cat.title, price: cat.price });
    load(true);
  };

  const deleteCategory = async (id: string) => {
    if (!confirm('Excluir esta categoria e TODOS os seus sabores permanentemente?')) return;
    try {
      await api.deleteCategory(id);
      load();
    } catch (err) {
      alert('Erro ao excluir categoria.');
    }
  };

  const createCategory = async () => {
    if (!newCatName.trim()) return alert('Informe o nome da categoria');
    setSavingCat(true);
    try {
      await api.saveCategory({ title: newCatName.trim(), price: parseFloat(newCatPrice) || 0 });
      setNewCatName('');
      setNewCatPrice('');
      setShowNewCat(false);
      load(true);
    } finally {
      setSavingCat(false);
    }
  };

  const addProduct = async (categoryId: string) => {
    await api.saveProduct({ category_id: categoryId, name: 'Novo Sabor', highlight: 0, available: 1 });
    load(true);
  };

  const saveProduct = async (prod: any) => {
    await api.saveProduct({
      id: prod.id,
      category_id: prod.category_id,
      name: prod.name,
      highlight: prod.highlight,
      available: prod.available ?? 1,
      image_url: prod.image_url,
    });
    load(true);
  };

  const handleImageUpload = async (catId: string, prodId: string, file: File) => {
    try {
      const { url } = await api.uploadImage(file);
      updateProd(catId, prodId, 'image_url', url);
      // Salva imediatamente
      const cat = catalog.find(c => c.id === catId);
      const prod = cat?.items.find((p: any) => p.id === prodId);
      if (prod) {
        await api.saveProduct({ ...prod, image_url: url });
        load(true);
      }
    } catch (err) {
      alert('Erro ao enviar imagem. Verifique o console.');
    }
  };

  const toggleAvailability = async (prod: any) => {
    await api.saveProduct({
      id: prod.id,
      category_id: prod.category_id,
      name: prod.name,
      highlight: prod.highlight,
      available: prod.available === 1 ? 0 : 1,
    });
    updateProd(prod.category_id, prod.id, 'available', prod.available === 1 ? 0 : 1);
    load(true);
  };

  const toggleHighlight = async (prod: any) => {
    await api.saveProduct({
      id: prod.id,
      category_id: prod.category_id,
      name: prod.name,
      highlight: prod.highlight === 1 ? 0 : 1,
      available: prod.available ?? 1,
    });
    updateProd(prod.category_id, prod.id, 'highlight', prod.highlight === 1 ? 0 : 1);
    load(true);
  };

  const deleteProduct = async (id: string) => {
    if (!confirm('Excluir este sabor permanentemente?')) return;
    await api.deleteProduct(id);
    load();
  };

  const updateCat = (catId: string, field: string, value: any) => {
    setCatalog(catalog.map(c => c.id === catId ? { ...c, [field]: value } : c));
  };

  const updateProd = (catId: string, prodId: string, field: string, value: any) => {
    setCatalog(catalog.map(c =>
      c.id === catId
        ? { ...c, items: c.items.map((p: any) => p.id === prodId ? { ...p, [field]: value } : p) }
        : c
    ));
  };

  if (loading) return (
    <div className="flex justify-center py-12">
      <div className="animate-spin w-8 h-8 border-4 border-pink-500 border-t-transparent rounded-full" />
    </div>
  );

  const totalProducts = catalog.reduce((s, c) => s + (c.items?.length || 0), 0);
  const availableProducts = catalog.reduce((s, c) => s + (c.items?.filter((p: any) => p.available !== 0).length || 0), 0);
  const outOfStock = totalProducts - availableProducts;

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <h2 className="text-2xl font-extrabold text-gray-800 flex items-center gap-2">
          <List className="text-pink-500" /> Catálogo de Sabores
        </h2>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="bg-green-100 text-green-700 px-3 py-1 rounded-full font-bold text-sm">{availableProducts} disponíveis</span>
          {outOfStock > 0 && (
            <span className="bg-red-100 text-red-600 px-3 py-1 rounded-full font-bold text-sm">{outOfStock} esgotados</span>
          )}
          <button
            onClick={() => setShowNewCat(true)}
            className="flex items-center gap-2 bg-pink-500 text-white px-4 py-2 rounded-xl font-bold text-sm hover:bg-pink-600 transition-colors"
          >
            <Plus size={16} /> Nova Categoria
          </button>
        </div>
      </div>

      {/* New Category Modal */}
      {showNewCat && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold text-gray-800">Nova Categoria</h3>
              <button onClick={() => setShowNewCat(false)}><X size={20} className="text-gray-400" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Nome da Categoria *</label>
                <input
                  autoFocus
                  value={newCatName}
                  onChange={e => setNewCatName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && createCategory()}
                  placeholder="Ex: Geladinho, Brownie..."
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Preço da Caixa (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  value={newCatPrice}
                  onChange={e => setNewCatPrice(e.target.value)}
                  placeholder="0,00"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none"
                />
              </div>
            </div>
            <button
              onClick={createCategory}
              disabled={savingCat}
              className="mt-4 w-full bg-pink-500 text-white py-3 rounded-xl font-bold hover:bg-pink-600 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {savingCat ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
              Criar Categoria
            </button>
          </div>
        </div>
      )}

      {outOfStock > 0 && (
        <div className="bg-orange-50 border border-orange-200 rounded-xl p-3 mb-5 text-sm text-orange-700 font-medium">
          ⚠️ {outOfStock} produto{outOfStock > 1 ? 's' : ''} esgotado{outOfStock > 1 ? 's' : ''} — ficam ocultos no cardápio dos clientes.
        </div>
      )}

      <div className="space-y-6">
        {catalog.map(cat => {
          const catAvailable = cat.items?.filter((p: any) => p.available !== 0).length || 0;
          const catTotal = cat.items?.length || 0;

          return (
            <div key={cat.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              {/* Category header */}
              <div className="bg-gradient-to-r from-pink-50 to-rose-50 border-b border-gray-100 p-4">
                <div className="flex items-end gap-4 flex-wrap">
                  <div className="flex-1">
                    <label className="block text-xs font-bold text-gray-500 mb-1.5">Nome da Categoria</label>
                    <input
                      type="text"
                      value={cat.title}
                      onChange={e => updateCat(cat.id, 'title', e.target.value)}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm font-bold focus:ring-2 focus:ring-pink-500 outline-none bg-white"
                    />
                  </div>
                  <div className="w-36">
                    <label className="block text-xs font-bold text-gray-500 mb-1.5">Preço da Caixa (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={cat.price}
                      onChange={e => updateCat(cat.id, 'price', parseFloat(e.target.value))}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-pink-500 outline-none bg-white"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => saveCategory(cat)}
                      className="flex items-center gap-1.5 bg-gray-800 text-white px-4 py-2 rounded-xl font-bold text-sm hover:bg-gray-900 transition-colors"
                    >
                      <Save size={14} /> Salvar
                    </button>
                    <button
                      onClick={() => deleteCategory(cat.id)}
                      className="flex items-center justify-center bg-red-50 text-red-500 w-10 h-10 rounded-xl hover:bg-red-100 transition-colors"
                      title="Excluir Categoria"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-2 text-xs text-gray-500">
                  <Tag size={11} />
                  <span>R$ {(cat.price || 0).toFixed(2).replace('.', ',')} por caixa</span>
                  <span className="mx-1">·</span>
                  <span>{catAvailable}/{catTotal} sabores disponíveis</span>
                </div>
              </div>

              {/* Products */}
              <div className="p-4">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-xs font-bold text-gray-400 uppercase flex items-center gap-2">
                    Sabores ({catTotal})
                  </h4>
                  <button
                    onClick={() => addProduct(cat.id)}
                    className="text-xs bg-pink-50 text-pink-600 px-3 py-1.5 rounded-lg font-bold hover:bg-pink-100 flex items-center gap-1 transition-colors"
                  >
                    <Plus size={13} /> Adicionar Sabor
                  </button>
                </div>

                <div className="space-y-2">
                  {(cat.items || []).map((prod: any) => {
                    const isAvailable = prod.available !== 0;
                    const isHighlight = prod.highlight === 1;

                    return (
                      <div
                        key={prod.id}
                        className={`flex items-center gap-3 rounded-xl p-3 border transition-all ${
                          isAvailable
                            ? 'bg-gray-50 border-gray-100'
                            : 'bg-red-50 border-red-100 opacity-75'
                        }`}
                      >
                        {/* Availability toggle */}
                        <button
                          onClick={() => toggleAvailability(prod)}
                          title={isAvailable ? 'Clique para marcar como esgotado' : 'Clique para reativar'}
                          className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                            isAvailable
                              ? 'bg-green-100 text-green-600 hover:bg-red-100 hover:text-red-500'
                              : 'bg-red-100 text-red-500 hover:bg-green-100 hover:text-green-600'
                          }`}
                        >
                          {isAvailable ? <Eye size={15} /> : <EyeOff size={15} />}
                        </button>

                        {/* Image preview / upload */}
                        <div className="relative group/img shrink-0 w-10 h-10 bg-gray-100 rounded-lg overflow-hidden border border-gray-200 shrink-0 flex items-center justify-center">
                          {prod.image_url ? (
                            <img src={api.getImageUrl(prod.image_url)} alt="Produto" className="w-full h-full object-cover" />
                          ) : (
                            <ImageIcon size={16} className="text-gray-400" />
                          )}
                          <label className="absolute inset-0 bg-black/50 text-white opacity-0 group-hover/img:opacity-100 flex items-center justify-center cursor-pointer transition-opacity">
                            <Plus size={16} />
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                if (e.target.files?.[0]) handleImageUpload(cat.id, prod.id, e.target.files[0]);
                              }}
                            />
                          </label>
                        </div>

                        {/* Name input */}
                        <input
                          type="text"
                          value={prod.name}
                          onChange={e => updateProd(cat.id, prod.id, 'name', e.target.value)}
                          className={`flex-1 border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none ${
                            isAvailable ? 'bg-white' : 'bg-red-50 line-through text-gray-400'
                          }`}
                          placeholder="Nome do sabor"
                        />

                        {/* Not available badge */}
                        {!isAvailable && (
                          <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0">
                            Esgotado
                          </span>
                        )}

                        {/* Highlight toggle */}
                        <button
                          onClick={() => toggleHighlight(prod)}
                          title={isHighlight ? 'Remover destaque' : 'Destacar produto'}
                          className={`shrink-0 p-1.5 rounded-lg transition-colors ${
                            isHighlight
                              ? 'text-yellow-500 bg-yellow-50 hover:bg-yellow-100'
                              : 'text-gray-300 hover:text-yellow-400 hover:bg-yellow-50'
                          }`}
                        >
                          {isHighlight ? <Star size={15} className="fill-yellow-500" /> : <Star size={15} />}
                        </button>

                        {/* Save */}
                        <button
                          onClick={() => saveProduct(prod)}
                          className="text-xs text-blue-600 font-bold hover:underline shrink-0 px-1"
                        >
                          Salvar
                        </button>

                        {/* Delete */}
                        <button
                          onClick={() => deleteProduct(prod.id)}
                          className="text-red-400 hover:text-red-600 p-1 shrink-0 transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    );
                  })}

                  {cat.items?.length === 0 && (
                    <p className="text-center text-gray-400 text-sm py-4">
                      Nenhum sabor cadastrado. Clique em "Adicionar Sabor".
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {catalog.length === 0 && (
          <div className="text-center py-16 text-gray-400">
            <List size={48} className="mx-auto mb-4 opacity-30" />
            <p className="font-medium">Nenhuma categoria no catálogo</p>
            <button
              onClick={() => setShowNewCat(true)}
              className="mt-4 inline-flex items-center gap-2 bg-pink-500 text-white px-6 py-2.5 rounded-xl font-bold text-sm hover:bg-pink-600 transition-colors"
            >
              <Plus size={16} /> Criar primeira categoria
            </button>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="mt-6 bg-gray-50 rounded-xl p-4">
        <p className="text-xs font-bold text-gray-500 mb-2">LEGENDA</p>
        <div className="flex flex-wrap gap-4 text-xs text-gray-600">
          <span className="flex items-center gap-1.5">
            <Eye size={13} className="text-green-600" /> Disponível no cardápio
          </span>
          <span className="flex items-center gap-1.5">
            <EyeOff size={13} className="text-red-500" /> Esgotado (oculto do cardápio) — clique para reativar
          </span>
          <span className="flex items-center gap-1.5">
            <Star size={13} className="text-yellow-500 fill-yellow-500" /> Destaque (aparece no topo)
          </span>
        </div>
      </div>
    </div>
  );
}
