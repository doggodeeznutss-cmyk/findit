import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import type { User } from '../lib/types';

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  refresh: () => Promise<User | null>;
  setUser: (user: User | null) => void;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await api<{ user: User | null }>('/api/auth/me');
      setUser(res.user);
      return res.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(() => ({ user, loading, refresh, setUser, logout }), [user, loading, refresh, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

// ---------------------------------------------------------------------------
// Location
// ---------------------------------------------------------------------------

type LocationContextValue = {
  city: string;
  setCity: (city: string) => void;
};

const LocationContext = createContext<LocationContextValue | null>(null);
const CITY_STORAGE_KEY = 'findit_city';

export function LocationProvider({ children }: { children: ReactNode }) {
  const [city, setCityState] = useState<string>(() => {
    try {
      return localStorage.getItem(CITY_STORAGE_KEY) || 'Benoni';
    } catch {
      return 'Benoni';
    }
  });
  const setCity = useCallback((next: string) => {
    setCityState(next);
    try {
      localStorage.setItem(CITY_STORAGE_KEY, next);
    } catch {
      /* storage may be disabled */
    }
  }, []);
  const value = useMemo(() => ({ city, setCity }), [city, setCity]);
  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

export function useLocation(): LocationContextValue {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error('useLocation must be used inside LocationProvider');
  return ctx;
}

// ---------------------------------------------------------------------------
// Toasts
// ---------------------------------------------------------------------------

type ToastKind = 'success' | 'error' | 'info';
type ToastItem = { id: number; kind: ToastKind; message: string };
type ToastContextValue = { push: (message: string, kind?: ToastKind) => void };

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  const push = useCallback(
    (message: string, kind: ToastKind = 'success') => {
      counter.current += 1;
      const id = counter.current;
      setToasts((list) => [...list.slice(-3), { id, kind, message }]);
      window.setTimeout(() => dismiss(id), 4200);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ push }), [push]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4 sm:bottom-6" aria-live="polite">
        {toasts.map((toast) => {
          const Icon = toast.kind === 'success' ? CheckCircle2 : toast.kind === 'error' ? AlertTriangle : Info;
          const tone = toast.kind === 'success' ? 'text-mint' : toast.kind === 'error' ? 'text-red-300' : 'text-lavender';
          return (
            <div key={toast.id} className="pointer-events-auto flex max-w-md animate-fade-up items-start gap-3 rounded-xl border border-line bg-panel/95 px-4 py-3 text-sm text-text-main shadow-glow backdrop-blur-xl">
              <Icon size={17} className={`mt-0.5 shrink-0 ${tone}`} />
              <span className="leading-snug">{toast.message}</span>
              <button onClick={() => dismiss(toast.id)} aria-label="Dismiss message" className="ml-1 text-text-muted hover:text-white">
                <X size={15} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}

/** Wrap API calls in pages and show a clear message when something fails. */
export function toastError(push: (message: string, kind?: ToastKind) => void, err: unknown) {
  push(errorMessage(err), 'error');
}