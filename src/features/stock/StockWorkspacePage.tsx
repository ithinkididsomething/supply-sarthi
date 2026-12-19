import { Warehouse } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { useWarehouseScope } from '@/app/WarehouseScopeProvider';
import { WorkspaceLayout, useWorkspaceTab } from '@/components/layout/WorkspaceLayout';
import { Button } from '@/components/ui/Button';
import { ProductConditionsPanel } from '@/features/inventory/ProductConditionsPanel';
import { StockOverviewPage } from '@/features/inventory/StockOverviewPage';
import { LocationIntelligencePanel } from '@/features/locations/LocationIntelligencePanel';
import { LocationOccupancyPage } from '@/features/locations/LocationOccupancyPage';
import { LocationsPage } from '@/features/locations/LocationsPage';
import { WarehouseInventoryMap } from '@/features/locations/WarehouseInventoryMap';
import { StockMovementsPage } from '@/features/movements/StockMovementsPage';
import { ProductsPage } from '@/features/products/ProductsPage';
import { WarehousesPage } from '@/features/warehouse/WarehousesPage';
import { cn } from '@/lib/utils/cn';

export function StockWorkspacePage() {
  const { t } = useTranslation();
  const { selectedWarehouse } = useWarehouseScope();
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeTab, setActiveTab } = useWorkspaceTab('items', [
    'items',
    'locations',
    'movements',
    'conditions',
  ]);
  const manageWarehouses = searchParams.get('manage') === 'warehouses';
  const itemsView = searchParams.get('view') === 'products' ? 'products' : 'balances';

  const setItemsView = (nextView: 'balances' | 'products') => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'items');
      next.set('view', nextView);
      return next;
    });
  };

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
    <div className="mx-auto w-full max-w-7xl">
      <WorkspaceLayout
        title={t('ia.stock')}
        subtitle={selectedWarehouse ? selectedWarehouse.name : t('ia.stockSubtitle')}
        actions={
          activeTab === 'locations' ? (
            <Button size="sm" variant="secondary" onClick={toggleManageWarehouses}>
              <Warehouse className="h-4 w-4" aria-hidden="true" />
              {t('warehouseScope.manage')}
            </Button>
          ) : undefined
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
          <div className="space-y-4">
            <div
              role="group"
              aria-label={t('inventory.viewSwitchLabel')}
              className="inline-flex rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-0.5"
            >
              <button
                type="button"
                aria-pressed={itemsView === 'balances'}
                onClick={() => setItemsView('balances')}
                className={cn(
                  'cursor-pointer rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors',
                  itemsView === 'balances'
                    ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-xs'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
                )}
              >
                {t('inventory.balancesTab')}
              </button>
              <button
                type="button"
                aria-pressed={itemsView === 'products'}
                onClick={() => setItemsView('products')}
                className={cn(
                  'cursor-pointer rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors',
                  itemsView === 'products'
                    ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-xs'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
                )}
              >
                {t('inventory.productsTitle')}
              </button>
            </div>
            {itemsView === 'balances' ? <StockOverviewPage /> : <ProductsPage />}
          </div>
        ) : activeTab === 'locations' ? (
          <div className="space-y-6">
            {manageWarehouses ? <WarehousesPage /> : null}
            <WarehouseInventoryMap />
            <LocationsPage />
            <LocationOccupancyPage />
            <LocationIntelligencePanel />
          </div>
        ) : activeTab === 'conditions' ? (
          <ProductConditionsPanel />
        ) : (
          <StockMovementsPage />
        )}
      </WorkspaceLayout>
    </div>
  );
}
