// FILE: src/context/AuthContext.tsx
// Auth puramente via D1 (email + senha) — sem Firebase, sem Google
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from 'react';
import { api } from '../services/api';

const STORAGE_KEY = 'gabs_auth';

interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  birthday?: string;
  photo_url?: string;
  total_orders?: number;
  total_spent_cents?: number;
}

interface LoyaltyConfig {
  goal: number;
  gift_desc: string;
}

interface AuthContextType {
  user: AuthUser | null;
  loyalty: LoyaltyConfig | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    birthday?: string;
    photo_url?: string;
  }) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function loadAuth(): { user: AuthUser | null; token: string | null; loyalty: LoyaltyConfig | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { user: null, token: null, loyalty: null };
    return JSON.parse(raw);
  } catch {
    return { user: null, token: null, loyalty: null };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const saved = loadAuth();
  const [user, setUser] = useState<AuthUser | null>(saved.user);
  const [loyalty, setLoyalty] = useState<LoyaltyConfig | null>(saved.loyalty);
  const [token, setToken] = useState<string | null>(saved.token);
  const [loading, setLoading] = useState(true);

  const persist = (u: AuthUser | null, t: string | null, l: LoyaltyConfig | null = null) => {
    setUser(u);
    setToken(t);
    setLoyalty(l);
    try {
      if (u && t) localStorage.setItem(STORAGE_KEY, JSON.stringify({ user: u, token: t, loyalty: l }));
      else localStorage.removeItem(STORAGE_KEY);
    } catch { }
  };

  const refreshUser = async () => {
    const currentToken = loadAuth().token;
    if (!currentToken) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.getMe();
      persist(res.user, currentToken, res.loyalty);
    } catch (e: any) {
      console.error('[AuthContext] refreshUser failed:', e.message);
      if (e.message?.includes('401') || e.message?.includes('Session expired')) {
        persist(null, null, null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Guard against double-init in StrictMode
    if ((window as any).__gabs_auth_init) return;
    (window as any).__gabs_auth_init = true;
    refreshUser();
  }, []);

  const login = async (email: string, password: string) => {
    setLoading(true);
    try {
      const res = await api.login({ email, password });
      persist(res.user, res.token);
      // Refresh to get full loyalty data
      const meRes = await api.getMe();
      persist(meRes.user, res.token, meRes.loyalty);
    } finally {
      setLoading(false);
    }
  };

  const register = async (data: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    birthday?: string;
    photo_url?: string;
  }) => {
    setLoading(true);
    try {
      const res = await api.register(data);
      persist(res.user, res.token);
      const meRes = await api.getMe();
      persist(meRes.user, res.token, meRes.loyalty);
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    persist(null, null, null);
    // Clear admin token too on logout
    try { localStorage.removeItem('gabs_admin_token'); } catch { }
  };

  return (
    <AuthContext.Provider value={{ user, loyalty, token, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return ctx;
}