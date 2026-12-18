import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { createContext, type ReactNode, useCallback, useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils/cn';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  title: string;
  variant: ToastVariant;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_CLASSES: Record<ToastVariant, string> = {
  info: 'border-[var(--color-info-border)] bg-[var(--color-surface)] text-[var(--color-text)]',
  success: 'border-[var(--color-success-border)] bg-[var(--color-surface)] text-[var(--color-text)]',
  warning: 'border-[var(--color-warning-border)] bg-[var(--color-surface)] text-[var(--color-text)]',
  error: 'border-[var(--color-critical-border)] bg-[var(--color-surface)] text-[var(--color-text)]',
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = crypto.randomUUID();
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => dismissToast(id), 4500);
    },
    [dismissToast],
  );

  return (
    <ToastContext.Provider value={{ pushToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-20 z-[var(--z-toast)] flex w-full max-w-sm flex-col gap-2 md:bottom-4"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            role="status"
            className={cn(
              'pointer-events-auto flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 shadow-[var(--shadow-md)]',
              VARIANT_CLASSES[item.variant],
            )}
          >
            <div className="flex items-center gap-2.5 text-sm">
              {item.variant === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--color-success)]" aria-hidden="true" />
              ) : item.variant === 'error' || item.variant === 'warning' ? (
                <AlertCircle className="h-4 w-4 shrink-0 text-[var(--color-critical)]" aria-hidden="true" />
              ) : (
                <Info className="h-4 w-4 shrink-0 text-[var(--color-info)]" aria-hidden="true" />
              )}
              <span>{item.title}</span>
            </div>
            <div className="flex items-center gap-2">
              {item.actionLabel && item.onAction ? (
                <button
                  type="button"
                  onClick={() => {
                    item.onAction?.();
                    dismissToast(item.id);
                  }}
                  className="text-xs font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
                >
                  {item.actionLabel}
                </button>
              ) : null}
              <button
                type="button"
                aria-label={t('actions.close')}
                onClick={() => dismissToast(item.id)}
                className="rounded p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      pushToast: () => {},
      dismissToast: () => {},
    };
  }
  return ctx;
}
