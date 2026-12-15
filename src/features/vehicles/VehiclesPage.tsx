import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { StatusBadge, type SemanticStatus } from '@/components/feedback/StatusBadge';
import { FormField } from '@/components/forms/FormField';
import { PageHeader } from '@/components/navigation/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import type { VehicleOperationalStatus } from '@/lib/validation/logistics';
import {
  createVehicle,
  fetchVehicles,
  updateVehicleStatus,
  vehicleKeys,
  type VehicleRow,
} from '@/services/vehicle.service';

const VEHICLE_STATUS_SEMANTIC: Record<VehicleOperationalStatus, SemanticStatus> = {
  available: 'healthy',
  assigned: 'pending',
  in_transit: 'pending',
  maintenance: 'critical',
  inactive: 'inactive',
};

export function VehiclesPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const canWrite = hasPermission(activeRole, 'logistics:write');

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [vehicleType, setVehicleType] = useState('Truck');
  const [capacity, setCapacity] = useState('');
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const query = useQuery({
    queryKey: vehicleKeys.list(orgId, page, search),
    queryFn: () => fetchVehicles(orgId, page, 20, search),
    enabled: Boolean(orgId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createVehicle({
        organization_id: orgId,
        vehicle_number: vehicleNumber.trim(),
        vehicle_type: vehicleType.trim() || 'Truck',
        capacity: capacity.trim() ? Number(capacity) : null,
      }),
    onSuccess: () => {
      setShowCreate(false);
      setVehicleNumber('');
      setCapacity('');
      setErrorKey(null);
      void queryClient.invalidateQueries({ queryKey: vehicleKeys.all });
    },
    onError: (err) => setErrorKey(mapAppError(err).messageKey),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: VehicleOperationalStatus }) =>
      updateVehicleStatus(id, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: vehicleKeys.all });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  const columns: DataTableColumn<VehicleRow>[] = [
    { key: 'number', header: t('logistics.vehicleNumber'), render: (r) => r.vehicle_number },
    { key: 'type', header: t('logistics.vehicleType'), render: (r) => r.vehicle_type },
    {
      key: 'capacity',
      header: t('logistics.capacity'),
      render: (r) => (r.capacity !== null ? String(r.capacity) : '-'),
    },
    {
      key: 'status',
      header: t('logistics.operationalStatus'),
      render: (r) => (
        <StatusBadge
          status={VEHICLE_STATUS_SEMANTIC[r.operational_status]}
          label={r.operational_status}
        />
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={t('logistics.vehiclesTitle')}
        description={t('logistics.vehiclesDescription')}
        actions={
          canWrite ? (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="rounded-md bg-[var(--color-primary)] px-3.5 py-2 text-sm font-medium text-white"
            >
              {t('logistics.addVehicle')}
            </button>
          ) : null
        }
      />

      {showCreate ? (
        <form
          onSubmit={handleSubmit}
          className="mb-6 grid gap-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:grid-cols-4"
        >
          {errorKey ? (
            <div role="alert" className="text-sm text-[var(--color-critical)] sm:col-span-4">
              {t(errorKey)}
            </div>
          ) : null}
          <FormField id="veh-num" label={t('logistics.vehicleNumber')} required>
            <input
              id="veh-num"
              required
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            />
          </FormField>
          <FormField id="veh-type" label={t('logistics.vehicleType')}>
            <input
              id="veh-type"
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            />
          </FormField>
          <FormField id="veh-cap" label={t('logistics.capacity')}>
            <input
              id="veh-cap"
              type="number"
              min={1}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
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
        rows={query.data?.rows ?? []}
        columns={columns}
        getRowId={(r) => r.id}
        isLoading={query.isLoading}
        errorMessage={query.error ? t(mapAppError(query.error).messageKey) : undefined}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        page={page}
        pageSize={20}
        totalCount={query.data?.total ?? 0}
        onPageChange={setPage}
        rowActions={
          canWrite
            ? (row) =>
                row.operational_status === 'available' || row.operational_status === 'maintenance' ? (
                  <button
                    type="button"
                    onClick={() =>
                      statusMutation.mutate({
                        id: row.id,
                        status: row.operational_status === 'available' ? 'maintenance' : 'available',
                      })
                    }
                    className="rounded-md border border-[var(--color-border)] px-2.5 py-1 text-xs font-medium"
                  >
                    {row.operational_status === 'available'
                      ? t('settings.disableMember')
                      : t('settings.enableMember')}
                  </button>
                ) : null
            : undefined
        }
      />
    </div>
  );
}
