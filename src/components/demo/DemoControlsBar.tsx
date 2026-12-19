import { QrCode, RotateCcw, ScanLine, Sparkles, Truck, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { resetDemoDbStorage } from '@/lib/demo/demoStore';
import { hasPermission, PRIMARY_ROLES, type PrimaryRole } from '@/lib/permissions';
import { cn } from '@/lib/utils/cn';

const SHORT_ROLE_KEYS: Record<PrimaryRole, string> = {
  admin: 'demoTools.roles.admin',
  warehouse_manager: 'demoTools.roles.manager',
  inventory_staff: 'demoTools.roles.inventory',
  logistics_staff: 'demoTools.roles.logistics',
};

export function DemoControlsBar() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { activeRole, isDemoSession, setDemoRole } = useAuth();
  const { pushToast } = useToast();
  const [open, setOpen] = useState(false);

  if (!isDemoSession || !setDemoRole) {
    return null;
  }

  const canGenerateQr = hasPermission(activeRole, 'qr:generate');

  const handleResetDemoDb = () => {
    resetDemoDbStorage();
    pushToast({
      title: t('demoTools.toasts.resetDb'),
      variant: 'info',
    });
    window.setTimeout(() => {
      window.location.reload();
    }, 350);
  };

  return (
    <div
      role="region"
      aria-label={t('demoTools.label')}
      className="pointer-events-none fixed right-3 bottom-20 z-40 flex flex-col items-end gap-2 lg:bottom-4 lg:right-4"
    >
      {open ? (
        <div className="pointer-events-auto w-64 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-primary)]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('demoTools.label')}</span>
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t('demoTools.collapse')}
              className="cursor-pointer rounded p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div
            className="mb-3 grid grid-cols-2 gap-1.5"
            role="group"
            aria-label={t('demoTools.switchRole')}
          >
            {PRIMARY_ROLES.map((role) => {
              const isActive = activeRole === role;
              return (
                <button
                  key={role}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setDemoRole(role)}
                  className={cn(
                    'cursor-pointer rounded-md border px-2 py-1 text-xs font-medium transition-colors',
                    isActive
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-[var(--color-primary)]',
                  )}
                >
                  {t(SHORT_ROLE_KEYS[role])}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-1.5 border-t border-[var(--color-border)] pt-2.5">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setOpen(false);
                navigate('/scan');
              }}
            >
              <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
              {t('demoTools.quickScan')}
            </Button>
            {canGenerateQr ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setOpen(false);
                  navigate('/scan?tab=qr');
                }}
              >
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                {t('demoTools.quickQr')}
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setOpen(false);
                navigate(`/shipments?action=new&t=${Date.now()}`);
              }}
            >
              <Truck className="h-3.5 w-3.5" aria-hidden="true" />
              {t('demoTools.quickShipment')}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={handleResetDemoDb}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {t('demoTools.resetDb')}
            </Button>
          </div>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={open ? t('demoTools.collapse') : t('demoTools.expand')}
        title={t('demoTools.label')}
        className="pointer-events-auto inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-primary)] text-[var(--color-primary-foreground)] shadow-[var(--shadow-md)] transition-[background-color,transform] duration-150 hover:-translate-y-px hover:bg-[var(--color-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
      >
        <Sparkles className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
