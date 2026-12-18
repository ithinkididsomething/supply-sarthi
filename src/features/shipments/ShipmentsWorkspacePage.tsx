import { useQuery } from '@tanstack/react-query';
import { LayoutGrid, List } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { useWarehouseScope } from '@/app/WarehouseScopeProvider';
import { useEntityDrawer } from '@/components/drawer/EntityDrawer';
import { LoadingState } from '@/components/feedback/StateViews';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { WorkspaceLayout, useWorkspaceTab } from '@/components/layout/WorkspaceLayout';
import { Button } from '@/components/ui/Button';
import { ShipmentsPage } from '@/features/shipments/ShipmentsPage';
import { VehiclesPage } from '@/features/vehicles/VehiclesPage';
import { fetchShipments, shipmentKeys } from '@/services/shipment.service';

const BOARD_STATUSES = [
  'draft',
  'ready',
  'assigned',
  'dispatched',
  'in_transit',
  'delivered',
  'delivery_failed',
] as const;

const LiveTrackingPage = lazy(() =>
  import('@/features/tracking/LiveTrackingPage').then((m) => ({ default: m.LiveTrackingPage })),
);

export function ShipmentsWorkspacePage() {
  const { t } = useTranslation();
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const { warehouseId, selectedWarehouse } = useWarehouseScope();
  const { openDrawer } = useEntityDrawer();
  const { activeTab, setActiveTab } = useWorkspaceTab('shipments', [
    'shipments',
    'vehicles',
    'map',
  ]);
  const [viewMode, setViewMode] = useState<'list' | 'board'>('list');

  const boardQuery = useQuery({
    queryKey: shipmentKeys.list(orgId, 1, '', warehouseId ?? 'all'),
    queryFn: () => fetchShipments({ orgId, page: 1, pageSize: 50, warehouseId }),
    enabled: Boolean(orgId) && activeTab === 'shipments' && viewMode === 'board',
  });

  return (
    <WorkspaceLayout
      title={t('ia.shipments')}
      subtitle={selectedWarehouse ? selectedWarehouse.name : t('ia.shipmentsSubtitle')}
      actions={
        activeTab === 'shipments' ? (
          <div className="inline-flex rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-0.5">
            <Button
              size="sm"
              variant={viewMode === 'list' ? 'primary' : 'ghost'}
              onClick={() => setViewMode('list')}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              {t('shipmentsWorkspace.views.list')}
            </Button>
            <Button
              size="sm"
              variant={viewMode === 'board' ? 'primary' : 'ghost'}
              onClick={() => setViewMode('board')}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              {t('shipmentsWorkspace.views.board')}
            </Button>
          </div>
        ) : undefined
      }
      tabs={[
        { id: 'shipments', label: t('shipmentsWorkspace.tabs.shipments') },
        { id: 'vehicles', label: t('shipmentsWorkspace.tabs.vehicles') },
        { id: 'map', label: t('shipmentsWorkspace.tabs.map') },
      ]}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {activeTab === 'shipments' ? (
        viewMode === 'list' ? (
          <ShipmentsPage />
        ) : (
          <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-4">
            {BOARD_STATUSES.map((status) => {
              const rows = (boardQuery.data?.rows ?? []).filter(
                (r) => r.shipment_status === status,
              );
              return (
                <div
                  key={status}
                  className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                      {t(`shipments.status.${status}`)}
                    </span>
                    <span className="rounded-full bg-[var(--color-surface)] px-2 py-0.5 text-xs font-medium">
                      {rows.length}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {rows.map((shp) => (
                      <button
                        key={shp.id}
                        type="button"
                        onClick={() => openDrawer('shipment', shp.id)}
                        className="w-full cursor-pointer rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-left shadow-xs hover:border-[var(--color-primary)]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[var(--color-primary)]">
                            {shp.shipment_number}
                          </span>
                          <StatusBadge
                            status={
                              shp.shipment_status === 'delivered'
                                ? 'healthy'
                                : shp.shipment_status === 'delivery_failed'
                                  ? 'critical'
                                  : 'pending'
                            }
                            label={t(`shipments.status.${shp.shipment_status}`)}
                          />
                        </div>
                        <p className="mt-1 truncate text-xs text-[var(--color-text-muted)]">
                          {shp.destination_address}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : activeTab === 'vehicles' ? (
        <VehiclesPage />
      ) : (
        <Suspense fallback={<LoadingState />}>
          <LiveTrackingPage />
        </Suspense>
      )}
    </WorkspaceLayout>
  );
}
