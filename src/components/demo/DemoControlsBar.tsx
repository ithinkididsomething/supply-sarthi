import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  PackagePlus,
  Radio,
  Sparkles,
  Truck,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import {
  simulateDemoConditionAlert,
  simulateDemoGpsPing,
  simulateDemoShipmentAdvance,
  simulateDemoStockReceipt,
} from '@/lib/demo/hackathonData';
import { PRIMARY_ROLES, type PrimaryRole } from '@/lib/permissions';
import { cn } from '@/lib/utils/cn';
import { analyticsKeys } from '@/services/analytics.service';
import { auditKeys } from '@/services/audit.service';
import { integrationKeys } from '@/services/integrations.service';
import { inventoryKeys } from '@/services/inventory.service';
import { shipmentKeys } from '@/services/shipment.service';
import { trackingKeys } from '@/services/tracking.service';
import { warehouseKeys } from '@/services/warehouse.service';

const SHORT_ROLE_KEYS: Record<PrimaryRole, string> = {
  admin: 'demoTools.roles.admin',
  warehouse_manager: 'demoTools.roles.manager',
  inventory_staff: 'demoTools.roles.inventory',
  logistics_staff: 'demoTools.roles.logistics',
};

export function DemoControlsBar() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { activeRole, isDemoSession, setDemoRole } = useAuth();
  const { pushToast } = useToast();
  const [collapsed, setCollapsed] = useState(false);

  if (!isDemoSession || !setDemoRole) {
    return null;
  }

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: analyticsKeys.all }),
      queryClient.invalidateQueries({ queryKey: inventoryKeys.all }),
      queryClient.invalidateQueries({ queryKey: warehouseKeys.all }),
      queryClient.invalidateQueries({ queryKey: shipmentKeys.all }),
      queryClient.invalidateQueries({ queryKey: trackingKeys.all }),
      queryClient.invalidateQueries({ queryKey: integrationKeys.all }),
      queryClient.invalidateQueries({ queryKey: auditKeys.all }),
    ]);
  };

  const handleSimGps = async () => {
    const res = simulateDemoGpsPing();
    await refreshAll();
    pushToast({
      title: t('demoTools.toasts.gps', { vehicle: res.vehicleNumber }),
      variant: 'success',
    });
  };

  const handleSimReceipt = async () => {
    const res = simulateDemoStockReceipt();
    await refreshAll();
    pushToast({
      title: t('demoTools.toasts.receipt', { qty: res.qty, sku: res.sku, location: res.location }),
      variant: 'success',
    });
  };

  const handleSimCondition = async () => {
    const res = simulateDemoConditionAlert();
    await refreshAll();
    pushToast({
      title: t('demoTools.toasts.condition', { sku: res.sku, condition: res.condition }),
      variant: 'info',
    });
  };

  const handleSimShipment = async () => {
    const res = simulateDemoShipmentAdvance();
    await refreshAll();
    pushToast({
      title: t('demoTools.toasts.shipment', {
        shipment: res.shipmentNumber,
        status: t(`shipments.status.${res.nextStatus}`),
      }),
      variant: 'success',
    });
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
              <Button size="sm" variant="secondary" onClick={() => void handleSimGps()}>
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                {t('demoTools.simulateGps')}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void handleSimReceipt()}>
                <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                {t('demoTools.simulateReceipt')}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void handleSimCondition()}>
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                {t('demoTools.simulateCondition')}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void handleSimShipment()}>
                <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                {t('demoTools.simulateShipment')}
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
