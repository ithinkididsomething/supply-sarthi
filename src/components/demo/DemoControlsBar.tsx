import {
  ChevronDown,
  ChevronUp,
  QrCode,
  RotateCcw,
  ScanLine,
  Sparkles,
  Truck,
} from 'lucide-react';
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
  const [collapsed, setCollapsed] = useState(true);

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
      className="border-b border-[var(--color-primary)]/25 bg-[var(--color-primary-subtle)]/60 px-3 py-1.5 sm:px-4 lg:px-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--color-primary)]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('demoTools.label')}</span>
          </span>

          {!collapsed ? (
            <div className="ml-1 flex flex-wrap items-center gap-1" role="group" aria-label={t('demoTools.switchRole')}>
              {PRIMARY_ROLES.map((role) => {
                const isActive = activeRole === role;
                return (
                  <button
                    key={role}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setDemoRole(role)}
                    className={cn(
                      'cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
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
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!collapsed ? (
            <>
              <Button type="button" size="sm" variant="secondary" onClick={() => navigate('/scan')}>
                <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
                {t('demoTools.quickScan')}
              </Button>
              {canGenerateQr ? (
                <Button type="button" size="sm" variant="secondary" onClick={() => navigate('/scan?tab=qr')}>
                  <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('demoTools.quickQr')}
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => navigate(`/shipments?action=new&t=${Date.now()}`)}
              >
                <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                {t('demoTools.quickShipment')}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={handleResetDemoDb}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                {t('demoTools.resetDb')}
              </Button>
            </>
          ) : null}
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? t('demoTools.expand') : t('demoTools.collapse')}
            className="cursor-pointer rounded p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-surface)]"
          >
            {collapsed ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
