'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle, XCircle, AlertTriangle, Info, X } from 'lucide-react';

type ToastType = 'success' | 'error' | 'warning' | 'info';

interface Toast {
  id: string;
  type: ToastType;
  message: string;
  duration?: number;
}

interface ToastContextValue {
  toasts: Toast[];
  addToast: (type: ToastType, message: string, duration?: number) => void;
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  toasts: [],
  addToast: () => {},
  removeToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

const ICONS: Record<ToastType, ReactNode> = {
  success: <CheckCircle className="h-5 w-5" aria-hidden="true" />,
  error: <XCircle className="h-5 w-5" aria-hidden="true" />,
  warning: <AlertTriangle className="h-5 w-5" aria-hidden="true" />,
  info: <Info className="h-5 w-5" aria-hidden="true" />,
};

const BORDER_COLORS: Record<ToastType, string> = {
  success: 'border-[color:var(--color-success-500)]',
  error: 'border-[color:var(--color-danger-500)]',
  warning: 'border-[color:var(--color-warning-500)]',
  info: 'border-[color:var(--color-brand-500)]',
};

const TEXT_COLORS: Record<ToastType, string> = {
  success: 'text-[color:var(--color-success-700)]',
  error: 'text-[color:var(--color-danger-700)]',
  warning: 'text-[color:var(--color-warning-700)]',
  info: 'text-[color:var(--color-brand-700)]',
};

const BG_COLORS: Record<ToastType, string> = {
  success: 'bg-[color:var(--color-success-50)]',
  error: 'bg-[color:var(--color-danger-50)]',
  warning: 'bg-[color:var(--color-warning-50)]',
  info: 'bg-[color:var(--color-brand-50)]',
};

// Portals only exist in the browser: useSyncExternalStore flips to true
// after hydration, while the server snapshot keeps the initial render free
// of createPortal (which would not survive the server/client markup match).
const emptySubscribe = () => () => {};
const browserSnapshot = () => true;
const serverSnapshot = () => false;

export function ToastProvider({ children }: { children: ReactNode }) {
  const mounted = useSyncExternalStore(emptySubscribe, browserSnapshot, serverSnapshot);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (type: ToastType, message: string, duration = 5000) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, type, message, duration }]);
      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
    },
    [removeToast],
  );

  return (
    <ToastContext.Provider value={{ toasts, addToast, removeToast }}>
      {children}
      {mounted &&
        createPortal(
          <div
            className="pointer-events-none fixed right-4 bottom-4 z-[100] flex flex-col-reverse gap-2"
            role="region"
            aria-label="Notifications"
          >
            {toasts.map((toast) => (
              <div
                key={toast.id}
                className={`animate-fade-in-up pointer-events-auto flex max-w-[420px] items-start gap-3 rounded-[var(--radius-lg)] border-[length:var(--bw-default)] p-4 shadow-[var(--shadow-dropdown)] transition-all duration-[var(--transition-duration)] ease-[var(--transition-easing)] ${BG_COLORS[toast.type]} ${BORDER_COLORS[toast.type]}`}
                role={toast.type === 'error' ? 'alert' : 'status'}
                aria-atomic="true"
              >
                <span className={`flex-shrink-0 ${TEXT_COLORS[toast.type]}`} aria-hidden="true">
                  {ICONS[toast.type]}
                </span>
                <p
                  className={`font-body flex-1 text-sm leading-snug font-semibold ${TEXT_COLORS[toast.type]}`}
                >
                  {toast.message}
                </p>
                <button
                  type="button"
                  onClick={() => removeToast(toast.id)}
                  className={`flex-shrink-0 rounded-[var(--radius-md)] p-0.5 transition-opacity duration-[var(--transition-duration)] hover:opacity-70 ${TEXT_COLORS[toast.type]}`}
                  aria-label="Dismiss notification"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </ToastContext.Provider>
  );
}

export function toastSuccess(message: string) {
  const event = new CustomEvent('pg-toast', {
    detail: { type: 'success' as ToastType, message },
  });
  window.dispatchEvent(event);
}

export function toastError(message: string) {
  const event = new CustomEvent('pg-toast', {
    detail: { type: 'error' as ToastType, message },
  });
  window.dispatchEvent(event);
}

/**
 * Global toast listener hook — instantiate once in app root.
 * Enables imperative toast calls from anywhere (e.g. in ky interceptors).
 */
export function useGlobalToastListener() {
  const { addToast } = useToast();

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { type: ToastType; message: string };
      if (detail?.type && detail?.message) {
        addToast(detail.type, detail.message);
      }
    };

    window.addEventListener('pg-toast', handler);
    return () => window.removeEventListener('pg-toast', handler);
  }, [addToast]);
}
