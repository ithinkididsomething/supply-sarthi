import { Truck, Warehouse } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { useWarehouseScope } from '@/app/WarehouseScopeProvider';
import { WorkspaceLayout, useWorkspaceTab } from '@/components/layout/WorkspaceLayout';
import { Button } from '@/components/ui/Button';
import { ProductConditionsPanel } from '@/features/inventory/ProductConditionsPanel';
import { StockOverviewPage } from '@/features/inventory/StockOverviewPage';
import { LocationOccupancyPage } from '@/features/locations/LocationOccupancyPage';
import { LocationsPage } from '@/features/locations/LocationsPage';
import { StockMovementsPage } from '@/features/movements/StockMovementsPage';
import { ProductsPage } from '@/features/products/ProductsPage';
import { WarehousesPage } from '@/features/warehouse/WarehousesPage';
import { hasPermission } from '@/lib/permissions';

export function StockWorkspacePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { activeRole } = useAuth();
  const { selectedWarehouse } = useWarehouseScope();
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeTab, setActiveTab } = useWorkspaceTab('items', [
    'items',
    'locations',
    'movements',
    'conditions',
  ]);
  const canShip = hasPermission(activeRole, 'shipments:write');
  const manageWarehouses = searchParams.get('manage') === 'warehouses';

  const toggleManageWarehouses = () => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'locations');
      if (manageWarehouses) {
        next.delete('manage');
      } else {
        next.set('manage', 'warehouses');
      }
      return next;
    });
  };

  return (
    <WorkspaceLayout
      title={t('ia.stock')}
      subtitle={selectedWarehouse ? selectedWarehouse.name : t('ia.stockSubtitle')}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {canShip ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate('/shipments?tab=shipments&action=new')}
            >
              <Truck className="h-4 w-4" aria-hidden="true" />
              {t('stockWorkspace.bulk.createShipment')}
            </Button>
          ) : null}
          {activeTab === 'locations' ? (
            <Button size="sm" variant="secondary" onClick={toggleManageWarehouses}>
              <Warehouse className="h-4 w-4" aria-hidden="true" />
              {t('warehouseScope.manage')}
            </Button>
          ) : null}
        </div>
      }
      tabs={[
        { id: 'items', label: t('stockWorkspace.tabs.items') },
        { id: 'locations', label: t('stockWorkspace.tabs.locations') },
        { id: 'movements', label: t('stockWorkspace.tabs.movements') },
        { id: 'conditions', label: t('stockWorkspace.tabs.conditions') },
      ]}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {activeTab === 'items' ? (
        <div className="space-y-6">
          <StockOverviewPage />
          <ProductsPage />
        </div>
      ) : activeTab === 'locations' ? (
        <div className="space-y-6">
          {manageWarehouses ? <WarehousesPage /> : null}
          <LocationsPage />
          <LocationOccupancyPage />
        </div>
      ) : activeTab === 'conditions' ? (
        <ProductConditionsPanel />
      ) : (
        <StockMovementsPage />
      )}
    </WorkspaceLayout>
  );
}
