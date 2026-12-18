import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { useWarehouseScope } from '@/app/WarehouseScopeProvider';
import { useEntityDrawer } from '@/components/drawer/EntityDrawer';
import { StatusBadge, type SemanticStatus } from '@/components/feedback/StatusBadge';
import { FormField } from '@/components/forms/FormField';
import { PageHeader } from '@/components/navigation/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import {
  type ShipmentStatus,
  validateShipmentDestination,
} from '@/lib/validation/logistics';
import {
  createShipment,
  fetchShipments,
  shipmentKeys,
  type ShipmentRow,
} from '@/services/shipment.service';
import { fetchWarehouses, warehouseKeys } from '@/services/warehouse.service';

const ALL_STATUSES: readonly ShipmentStatus[] = [
  'draft',
  'ready',
  'assigned',
  'dispatched',
  'in_transit',
  'delivery_failed',
  'delivered',
  'cancelled',
];

const SHIPMENT_SEMANTIC: Record<ShipmentStatus, SemanticStatus> = {
  draft: 'inactive',
  ready: 'pending',
  assigned: 'pending',
  dispatched: 'pending',
  in_transit: 'pending',
  delivery_failed: 'critical',
  delivered: 'healthy',
  cancelled: 'inactive',
};

export function ShipmentsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const canWrite = hasPermission(activeRole, 'logistics:write');
  const [searchParams] = useSearchParams();
  const { warehouseId: scopedWarehouseId } = useWarehouseScope();
  const { openDrawer } = useEntityDrawer();

  const urlStatus = searchParams.get('status') as ShipmentStatus | null;
  const initialStatus = urlStatus && ALL_STATUSES.includes(urlStatus) ? urlStatus : '';

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<ShipmentStatus | ''>(initialStatus);
  const [warehouseFilter, setWarehouseFilter] = useState(scopedWarehouseId ?? '');
  const [showCreate, setShowCreate] = useState(() => searchParams.get('action') === 'new');
  const [warehouseId, setWarehouseId] = useState(scopedWarehouseId ?? '');
  const [destination, setDestination] = useState('');
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const warehousesQuery = useQuery({
    queryKey: warehouseKeys.list(orgId, 1, ''),
    queryFn: () => fetchWarehouses(orgId, 1, 50),
    enabled: Boolean(orgId),
  });

  const shipmentsQuery = useQuery({
    queryKey: shipmentKeys.list(orgId, page, statusFilter, warehouseFilter),
    queryFn: () =>
      fetchShipments({
        orgId,
        page,
        pageSize: 20,
        status: statusFilter,
        warehouseId: warehouseFilter,
      }),
    enabled: Boolean(orgId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createShipment({
        warehouseId: warehouseId || warehousesQuery.data?.rows[0]?.id || '',
        destinationAddress: destination.trim(),
      }),
    onSuccess: (created) => {
      setShowCreate(false);
      setDestination('');
      setErrorKey(null);
      void queryClient.invalidateQueries({ queryKey: shipmentKeys.all });
      openDrawer('shipment', created.id);
    },
    onError: (err) => setErrorKey(mapAppError(err).messageKey),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const err = validateShipmentDestination(destination);
    if (err) {
      setErrorKey(err);
      return;
    }
    createMutation.mutate();
  };

  const columns: DataTableColumn<ShipmentRow>[] = [
    {
      key: 'number',
      header: t('logistics.shipmentNumber'),
      render: (r) => (
        <button
          type="button"
          onClick={() => openDrawer('shipment', r.id)}
          className="cursor-pointer font-medium text-[var(--color-primary)] hover:underline"
        >
          {r.shipment_number}
        </button>
      ),
    },
    { key: 'dest', header: t('logistics.destination'), render: (r) => r.destination_address },
    {
      key: 'status',
      header: t('logistics.status'),
      render: (r) => (
        <StatusBadge
          status={SHIPMENT_SEMANTIC[r.shipment_status]}
          label={t(`logistics.shipmentStatus.${r.shipment_status}`)}
        />
      ),
    },
    {
      key: 'created',
      header: t('inventory.timestamp'),
      render: (r) => new Date(r.created_at).toLocaleString(),
    },
  ];

  return (
    <div>
      <PageHeader
        title={t('logistics.shipmentsTitle')}
        description={t('logistics.shipmentsDescription')}
        actions={
          canWrite ? (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="rounded-md bg-[var(--color-primary)] px-3.5 py-2 text-sm font-medium text-white"
            >
              {t('logistics.createShipment')}
            </button>
          ) : null
        }
      />

      {showCreate ? (
        <form
          onSubmit={handleSubmit}
          className="mb-6 grid gap-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:grid-cols-3"
        >
          {errorKey ? (
            <div role="alert" className="text-sm text-[var(--color-critical)] sm:col-span-3">
              {t(errorKey)}
            </div>
          ) : null}
          <FormField id="shp-wh" label={t('inventory.warehouse')} required>
            <select
              id="shp-wh"
              value={warehouseId || warehousesQuery.data?.rows[0]?.id || ''}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            >
              {(warehousesQuery.data?.rows ?? []).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField id="shp-dest" label={t('logistics.destination')} required>
            <input
              id="shp-dest"
              required
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            />
          </FormField>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="h-9 rounded-md bg-[var(--color-primary)] px-4 text-sm font-medium text-white"
            >
              {t('actions.create')}
            </button>
          </div>
        </form>
      ) : null}

      <DataTable
        rows={shipmentsQuery.data?.rows ?? []}
        columns={columns}
        getRowId={(r) => r.id}
        isLoading={shipmentsQuery.isLoading}
        errorMessage={
          shipmentsQuery.error ? t(mapAppError(shipmentsQuery.error).messageKey) : undefined
        }
        onRetry={() => void shipmentsQuery.refetch()}
        filterSlot={
          <div className="flex gap-2">
            <select
              aria-label={t('logistics.status')}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as ShipmentStatus | '');
                setPage(1);
              }}
              className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
            >
              <option value="">{t('logistics.allStatuses')}</option>
              {ALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`logistics.shipmentStatus.${s}`)}
                </option>
              ))}
            </select>
            <select
              aria-label={t('inventory.warehouse')}
              value={warehouseFilter}
              onChange={(e) => {
                setWarehouseFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
            >
              <option value="">{t('logistics.allWarehouses')}</option>
              {(warehousesQuery.data?.rows ?? []).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        }
        page={page}
        pageSize={20}
        totalCount={shipmentsQuery.data?.total ?? 0}
        onPageChange={setPage}
      />
    </div>
  );
}
