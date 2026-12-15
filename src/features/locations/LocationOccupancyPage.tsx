import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { PageHeader } from '@/components/navigation/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { mapAppError } from '@/lib/errors';
import {
  fetchLocationOccupancy,
  type LocationOccupancyRow,
  warehouseKeys,
} from '@/services/warehouse.service';

export function LocationOccupancyPage() {
  const { t } = useTranslation();
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id ?? '';

  const query = useQuery({
    queryKey: warehouseKeys.occupancy(orgId),
    queryFn: () => fetchLocationOccupancy(orgId),
    enabled: Boolean(orgId),
  });

  const columns: DataTableColumn<LocationOccupancyRow>[] = [
    { key: 'wh', header: t('inventory.warehouse'), render: (r) => r.warehouse_name },
    { key: 'code', header: t('warehouse.locationCode'), render: (r) => r.location_code },
    { key: 'name', header: t('warehouse.locationName'), render: (r) => r.location_name },
    { key: 'onHand', header: t('inventory.onHand'), render: (r) => String(r.total_on_hand) },
    {
      key: 'cap',
      header: t('warehouse.capacity'),
      render: (r) => (r.capacity !== null ? String(r.capacity) : '-'),
    },
    {
      key: 'pct',
      header: t('warehouse.utilization'),
      render: (r) => (r.occupancy_pct !== null ? `${r.occupancy_pct}%` : '-'),
    },
  ];

  return (
    <div>
      <PageHeader
        title={t('warehouse.occupancyTitle')}
        description={t('warehouse.occupancyDescription')}
      />
      <DataTable
        rows={query.data ?? []}
        columns={columns}
        getRowId={(r) => r.location_id}
        isLoading={query.isLoading}
        errorMessage={query.error ? t(mapAppError(query.error).messageKey) : undefined}
      />
    </div>
  );
}
