import { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { Save, Loader2, CheckCircle, Store, CreditCard, Truck, ToggleLeft, ToggleRight, Gift } from 'lucide-react';

const Field = ({ label, hint, type = 'text', placeholder = '', value, onChange }: {
  label: string; hint?: string; type?: string; placeholder?: string;
  value: string; onChange: (val: string) => void;
}) => (
  <div>
    <label className="block text-sm font-bold text-gray-700 mb-1">{label}</label>
    {hint && <p className="text-xs text-gray-400 mb-1.5">{hint}</p>}
    <input
      type={type} value={value} onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none"
    />
  </div>
);

export default function ConfigTab() {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loading, setLoading]   = useState(true);
  const [saving, setSaving]     = useState(false);
  const [saved, setSaved]       = useState(false);

  useEffect(() => {
    api.getSettings().then((s: any) => { setSettings(s || {}); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const update = (key: string, value: string) => {
    setSettings(prev => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const toggleOpen = () => {
    const newVal = settings.store_open === '0' ? '1' : '0';
    update('store_open', newVal);
  };

  const save = async () => {
    setSaving(true);
    try {
      await api.saveSettings(settings);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch {
      alert('Erro ao salvar configurações');
    } finally {
      setSaving(false);
    }
  };

  const isOpen = settings.store_open !== '0';

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <Loader2 className="animate-spin text-pink-500" size={32} />
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-black text-gray-800">Configurações</h2>
        <p className="text-sm text-gray-400 mt-1">Dados da loja, PIX e entrega</p>
      </div>

      {/* Status da loja */}
      <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-bold text-gray-800">Status da loja</p>
            <p className="text-xs text-gray-400 mt-0.5">Controla se clientes podem fazer pedidos</p>
          </div>
          <button onClick={toggleOpen} className="flex items-center gap-2 transition-colors">
            {isOpen
              ? <><ToggleRight size={36} className="text-green-500" /><span className="text-sm font-bold text-green-600">Aberta</span></>
              : <><ToggleLeft  size={36} className="text-gray-400"  /><span className="text-sm font-bold text-gray-400">Fechada</span></>
            }
          </button>
        </div>
      </div>

      {/* Dados da loja */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-pink-600 font-bold">
          <Store size={18} /> Dados da Loja
        </div>
        <Field label="Nome da loja"          value={settings.store_name || ''} onChange={v => update('store_name', v)} placeholder="Gab's Doces" />
        <Field label="WhatsApp"              value={settings.whatsapp   || ''} onChange={v => update('whatsapp', v)}   placeholder="11999999999" hint="Número sem +55, usado para receber pedidos" />
        <Field label="Telefone (opcional)"   value={settings.phone      || ''} onChange={v => update('phone', v)}      placeholder="11999999999" />
      </div>

      {/* Fidelidade */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-pink-600 font-bold">
          <Gift size={18} /> Programa de Fidelidade
        </div>
        <Field 
          label="Meta de pedidos para o prêmio" 
          type="number" 
          value={settings.loyalty_goal || ''} 
          onChange={v => update('loyalty_goal', v)} 
          placeholder="10" 
          hint="Quantidade de pedidos para o cliente ganhar o prêmio" 
        />
        <Field 
          label="Descrição do prêmio" 
          value={settings.loyalty_gift_desc || ''} 
          onChange={v => update('loyalty_gift_desc', v)} 
          placeholder="1x Dindin Especial GRÁTIS" 
          hint="O que o cliente ganha ao atingir a meta" 
        />
      </div>

      {/* PIX */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-green-600 font-bold">
          <CreditCard size={18} /> Configuração PIX
        </div>
        <Field label="Chave PIX"       value={settings.pix_key  || ''} onChange={v => update('pix_key', v)}  placeholder="email@exemplo.com ou CPF/CNPJ" hint="CNPJ, CPF, telefone, email ou chave aleatória" />
        <Field label="Nome do titular" value={settings.pix_name || ''} onChange={v => update('pix_name', v)} placeholder="GABRIELA SILVA"  hint="Sem acentos, como aparece no comprovante" />
        <Field label="Cidade"          value={settings.pix_city || ''} onChange={v => update('pix_city', v)} placeholder="SAO PAULO"        hint="Sem acentos, em maiúsculas" />
        <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-sm text-green-700">
          💡 Esses dados geram o QR Code PIX automaticamente no checkout — sem depender do MercadoPago.
        </div>
      </div>

      {/* Entrega */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-blue-600 font-bold">
          <Truck size={18} /> Configuração de Entrega
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Latitude da loja"  type="number" value={settings.store_lat || ''} onChange={v => update('store_lat', v)} placeholder="-8.1234"  hint="Ex: -8.1630" />
          <Field label="Longitude da loja" type="number" value={settings.store_lng || ''} onChange={v => update('store_lng', v)} placeholder="-34.9012" hint="Ex: -34.9050" />
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-700">
          📍 Para pegar as coordenadas: abra o Google Maps, clique com o botão direito no endereço da loja e copie latitude e longitude.
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Taxa base (R$)"   type="number" value={settings.delivery_fee_base  || ''} onChange={v => update('delivery_fee_base', v)}  placeholder="5.00" />
          <Field label="Raio máximo (km)" type="number" value={settings.delivery_radius_km || ''} onChange={v => update('delivery_radius_km', v)} placeholder="10" />
        </div>
        <Field
          label="Entrega grátis acima de (R$)"
          type="number"
          value={settings.free_delivery_above || ''}
          onChange={v => update('free_delivery_above', v)}
          placeholder="80.00"
          hint="Deixe em branco para não oferecer frete grátis"
        />
      </div>

      <button
        onClick={save} disabled={saving}
        className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold text-base transition-colors shadow-sm ${
          saved ? 'bg-green-500 text-white' : 'bg-pink-500 text-white hover:bg-pink-600'
        } disabled:opacity-60`}
      >
        {saving ? <><Loader2 size={18} className="animate-spin" /> Salvando...</>
          : saved ? <><CheckCircle size={18} /> Salvo!</>
          : <><Save size={18} /> Salvar configurações</>}
      </button>
    </div>
  );
}
