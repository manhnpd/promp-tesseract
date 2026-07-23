'use client';

import {
  createContext,
  useContext,
  useCallback,
  useMemo,
  useState,
  useRef,
  type ReactNode,
} from 'react';
import { useT } from '@/lib/i18n';
import { CheckCircle2, XCircle, Info, AlertTriangle, X } from 'lucide-react';
import { cnLite } from '@/lib/utils-cn';

type ToastKind = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  message?: string;
  durationMs: number;
}

interface ToastApi {
  success: (_title: string, _message?: string) => void;
  error: (_title: string, _message?: string) => void;
  info: (_title: string, _message?: string) => void;
  warning: (_title: string, _message?: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    // Fallback: no-op (e.g. when used outside provider)
    return {
      success: () => {},
      error: () => {},
      info: () => {},
      warning: () => {},
    };
  }
  return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useT();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counterRef = useRef(0);

  const push = useCallback((kind: ToastKind, title: string, message?: string, durationMs = 3500) => {
    counterRef.current += 1;
    const id = counterRef.current;
    setToasts((prev) => [...prev, { id, kind, title, message, durationMs }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, durationMs);
  }, []);

  // Memoize the API so consumers that put `toast` into useEffect deps don't
  // re-fire the effect on every render of <ToastProvider>. Without this, a
  // single toast push triggers setToasts → re-render → new `api` reference
  // → re-fire effect → push again, producing an infinite loop.
  const api = useMemo<ToastApi>(
    () => ({
      success: (title, message) => push('success', title, message),
      error: (title, message) => push('error', title, message, 5000),
      info: (title, message) => push('info', title, message),
      warning: (title, message) => push('warning', title, message, 4500),
    }),
    [push],
  );

  function dismiss(id: number) {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        role="region"
        aria-label="Notifications"
        className="pointer-events-none fixed right-4 top-4 z-[100] flex w-full max-w-sm flex-col gap-2"
      >
        {toasts.map((t) => (
          <ToastView key={t.id} toast={t} onDismiss={() => dismiss(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({ toast, onDismiss }: { toast: ToastItem; onDismiss: () => void }) {
  const Icon = {
    success: CheckCircle2,
    error: XCircle,
    info: Info,
    warning: AlertTriangle,
  }[toast.kind];

  const styles = {
    success: 'text-emerald-700 dark:text-emerald-300',
    error: 'text-destructive',
    info: 'text-sky-700 dark:text-sky-300',
    warning: 'text-amber-700 dark:text-amber-300',
  }[toast.kind];

  return (
    <div
      role="alert"
      className={cnLite(
        'glass pointer-events-auto flex items-start gap-3 rounded-lg border px-4 py-3 shadow-xl animate-fade-in',
        styles,
      )}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold">{toast.title}</div>
        {toast.message ? (
          <div className="mt-0.5 text-xs opacity-90">{toast.message}</div>
        ) : null}
      </div>
      <button
        onClick={onDismiss}
        aria-label="Đóng"
        className="rounded p-1 opacity-60 hover:opacity-100"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
