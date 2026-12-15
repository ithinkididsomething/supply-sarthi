import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { FormField } from '@/components/forms/FormField';
import { PageHeader } from '@/components/navigation/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import type { LocationType } from '@/lib/supabase/database.types';
import {
  createLocation,
  fetchLocations,
  fetchWarehouses,
  type LocationRow,
  warehouseKeys,
} from '@/services/warehouse.service';

const LOCATION_TYPES: readonly LocationType[] = ['zone', 'aisle', 'rack', 'shelf', 'bin'];

export function LocationsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const canWrite = hasPermission(activeRole, 'warehouse:write');

  const [showCreate, setShowCreate] = useState(false);
  const [warehouseId, setWarehouseId] = useState('');
  const [parentId, setParentId] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<LocationType>('bin');
  const [capacity, setCapacity] = useState('');
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const warehousesQuery = useQuery({
    queryKey: warehouseKeys.list(orgId, 1, ''),
    queryFn: () => fetchWarehouses(orgId, 1, 50),
    enabled: Boolean(orgId),
  });

  const locationsQuery = useQuery({
    queryKey: warehouseKeys.locations(orgId),
    queryFn: () => fetchLocations(orgId),
    enabled: Boolean(orgId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createLocation({
        organization_id: orgId,
        warehouse_id: warehouseId || warehousesQuery.data?.rows[0]?.id || '',
        parent_location_id: parentId || null,
        location_code: code.trim(),
        location_name: name.trim(),
        location_type: type,
        capacity: capacity.trim() ? Number(capacity) : null,
      }),
    onSuccess: () => {
      setShowCreate(false);
      setCode('');
      setName('');
      setCapacity('');
      setErrorKey(null);
      void queryClient.invalidateQueries({ queryKey: warehouseKeys.all });
    },
    onError: (err) => setErrorKey(mapAppError(err).messageKey),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  const columns: DataTableColumn<LocationRow>[] = [
    { key: 'code', header: t('warehouse.locationCode'), render: (r) => r.location_code },
    { key: 'name', header: t('warehouse.locationName'), render: (r) => r.location_name },
    { key: 'type', header: t('warehouse.locationType'), render: (r) => r.location_type },
    {
      key: 'capacity',
      header: t('warehouse.capacity'),
      render: (r) => (r.capacity !== null ? String(r.capacity) : '-'),
    },
    {
      key: 'status',
      header: t('settings.memberStatus'),
      render: (r) => (
        <StatusBadge
          status={r.status === 'active' ? 'healthy' : r.status === 'full' ? 'pending' : 'inactive'}
          label={r.status}
        />
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={t('warehouse.locationsTitle')}
        description={t('warehouse.locationsDescription')}
        actions={
          canWrite ? (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="rounded-md bg-[var(--color-primary)] px-3.5 py-2 text-sm font-medium text-white"
            >
              {t('warehouse.addLocation')}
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
          <FormField id="loc-wh" label={t('inventory.warehouse')} required>
            <select
              id="loc-wh"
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
          <FormField id="loc-parent" label={t('warehouse.parentLocation')}>
            <select
              id="loc-parent"
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            >
              <option value="">{t('actions.cancel')}</option>
              {(locationsQuery.data ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.location_code}
                </option>
              ))}
            </select>
          </FormField>
          <FormField id="loc-type" label={t('warehouse.locationType')} required>
            <select
              id="loc-type"
              value={type}
              onChange={(e) => setType(e.target.value as LocationType)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            >
              {LOCATION_TYPES.map((lt) => (
                <option key={lt} value={lt}>
                  {lt}
                </option>
              ))}
            </select>
          </FormField>
          <FormField id="loc-code" label={t('warehouse.locationCode')} required>
            <input
              id="loc-code"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            />
          </FormField>
          <FormField id="loc-name" label={t('warehouse.locationName')} required>
            <input
              id="loc-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            />
          </FormField>
          <FormField id="loc-cap" label={t('warehouse.capacity')}>
            <input
              id="loc-cap"
              type="number"
              min={0}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            />
          </FormField>
          <div className="flex justify-end gap-2 sm:col-span-3">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm"
            >
              {t('actions.cancel')}
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="rounded-md bg-[var(--color-primary)] px-3.5 py-1.5 text-sm font-medium text-white"
            >
              {t('actions.create')}
            </button>
          </div>
        </form>
      ) : null}

      <DataTable
        rows={locationsQuery.data ?? []}
        columns={columns}
        getRowId={(r) => r.id}
        isLoading={locationsQuery.isLoading}
        errorMessage={
          locationsQuery.error ? t(mapAppError(locationsQuery.error).messageKey) : undefined
        }
      />
    </div>
  );
}
