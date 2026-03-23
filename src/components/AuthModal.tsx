import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Loader2, X, Lock, Mail, User } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export function AuthModal({
  open,
  onClose,
  initialMode = 'login'
}: {
  open: boolean;
  onClose: () => void;
  initialMode?: 'login' | 'register';
}) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [form, setForm] = useState({ name: '', phone: '', email: '', password: '', birthday: '' });
  const [error, setError] = useState('');
  const [loadingLocal, setLoadingLocal] = useState(false);
  
  const { login, register } = useAuth();

  if (!open) return null;

  const submit = async () => {
    setError('');
    const { name, phone, email, password, birthday } = form;

    if (!email || password.length < 6) {
      setError('E-mail e senha (mínimo 6 caracteres) são obrigatórios.');
      return;
    }

    if (mode === 'register' && (!name || !phone)) {
      setError('Nome e celular são obrigatórios para cadastro.');
      return;
    }

    setLoadingLocal(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({ name, phone, email, password, birthday });
      }
      onClose(); // success!
    } catch (e: any) {
      setError(e.message || 'Ocorreu um erro.');
    } finally {
      setLoadingLocal(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          onClick={onClose}
        />
        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 20 }}
          className="bg-white w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl relative z-10 p-6"
        >
          <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600">
            <X size={20} />
          </button>

          <div className="text-center mb-6">
            <div className="w-16 h-16 bg-pink-100 text-pink-500 rounded-2xl flex items-center justify-center mx-auto mb-3">
              <Lock size={28} />
            </div>
            <h2 className="text-xl font-black text-gray-800">
              {mode === 'login' ? 'Bem-vindo de volta!' : 'Criar Conta'}
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Faça login para salvar seus pedidos e ganhar prêmios!
            </p>
          </div>

          <div className="flex bg-gray-100 p-1 rounded-xl mb-6">
            <button
              onClick={() => { setMode('login'); setError(''); }}
              className={`flex-1 py-2 text-sm font-bold rounded-lg transition-colors ${mode === 'login' ? 'bg-white shadow text-pink-600' : 'text-gray-500 hover:text-gray-700'}`}
            >
              Entrar
            </button>
            <button
              onClick={() => { setMode('register'); setError(''); }}
              className={`flex-1 py-2 text-sm font-bold rounded-lg transition-colors ${mode === 'register' ? 'bg-white shadow text-pink-600' : 'text-gray-500 hover:text-gray-700'}`}
            >
              Cadastrar
            </button>
          </div>

          <div className="space-y-3">
            {mode === 'register' && (
              <>
                <div className="relative">
                  <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input type="text" placeholder="Seu nome" value={form.name} name="name" autoComplete="name" onChange={e => setForm({ ...form, name: e.target.value })}
                    className="w-full pl-9 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-pink-500" />
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-xs">📞</span>
                  <input type="tel" placeholder="Seu WhatsApp" value={form.phone} name="tel" autoComplete="tel" onChange={e => setForm({ ...form, phone: e.target.value })}
                    className="w-full pl-9 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-pink-500" />
                </div>
              </>
            )}

            <div className="relative">
              <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input type="email" placeholder="E-mail" value={form.email} name="email" autoComplete="email" onChange={e => setForm({ ...form, email: e.target.value })}
                className="w-full pl-9 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-pink-500" />
            </div>

            <div className="relative">
              <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input type="password" placeholder="Senha" value={form.password} name="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} onChange={e => setForm({ ...form, password: e.target.value })}
                className="w-full pl-9 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-pink-500" />
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs text-gray-400 mb-1 ml-1">Aniversário (para ganhar o mimo 🎂)</label>
                <input type="date" value={form.birthday} onChange={e => setForm({ ...form, birthday: e.target.value })}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-pink-500" />
              </div>
            )}

            {error && <p className="text-red-500 text-xs font-bold text-center mt-2">{error}</p>}

            <button onClick={submit} disabled={loadingLocal}
              className="w-full bg-pink-500 text-white mt-4 py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-pink-600 transition-colors disabled:opacity-70">
              {loadingLocal && <Loader2 size={16} className="animate-spin" />}
              {mode === 'login' ? 'Acessar Conta' : 'Criar Conta'}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
