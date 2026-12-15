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
import {
  createWarehouse,
  fetchWarehouses,
  warehouseKeys,
  type WarehouseRow,
} from '@/services/warehouse.service';

export function WarehousesPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const canWrite = hasPermission(activeRole, 'warehouse:write');

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const query = useQuery({
    queryKey: warehouseKeys.list(orgId, page, search),
    queryFn: () => fetchWarehouses(orgId, page, 20, search),
    enabled: Boolean(orgId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createWarehouse({
        organization_id: orgId,
        warehouse_code: code.trim(),
        name: name.trim(),
        address: address.trim(),
        latitude: latitude.trim() ? Number(latitude) : null,
        longitude: longitude.trim() ? Number(longitude) : null,
      }),
    onSuccess: () => {
      setShowCreate(false);
      setCode('');
      setName('');
      setAddress('');
      setLatitude('');
      setLongitude('');
      setErrorKey(null);
      void queryClient.invalidateQueries({ queryKey: warehouseKeys.all });
    },
    onError: (err) => setErrorKey(mapAppError(err).messageKey),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  const columns: DataTableColumn<WarehouseRow>[] = [
    { key: 'code', header: t('warehouse.code'), render: (r) => r.warehouse_code },
    { key: 'name', header: t('warehouse.name'), render: (r) => r.name },
    { key: 'address', header: t('warehouse.address'), render: (r) => r.address || '-' },
    {
      key: 'coords',
      header: t('warehouse.latitude'),
      render: (r) => (r.latitude !== null && r.longitude !== null ? `${r.latitude}, ${r.longitude}` : '-'),
    },
    {
      key: 'status',
      header: t('settings.memberStatus'),
      render: (r) => (
        <StatusBadge
          status={r.status === 'active' ? 'healthy' : 'inactive'}
          label={r.status === 'active' ? t('inventory.active') : t('inventory.inactive')}
        />
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={t('warehouse.title')}
        description={t('warehouse.description')}
        actions={
          canWrite ? (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="rounded-md bg-[var(--color-primary)] px-3.5 py-2 text-sm font-medium text-white"
            >
              {t('warehouse.addWarehouse')}
            </button>
          ) : null
        }
      />

      {showCreate ? (
        <form
          onSubmit={handleSubmit}
          className="mb-6 grid gap-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:grid-cols-5"
        >
          {errorKey ? (
            <div role="alert" className="text-sm text-[var(--color-critical)] sm:col-span-5">
              {t(errorKey)}
            </div>
          ) : null}
          <FormField id="wh-code" label={t('warehouse.code')} required>
            <input
              id="wh-code"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            />
          </FormField>
          <FormField id="wh-name" label={t('warehouse.name')} required>
            <input
              id="wh-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            />
          </FormField>
          <FormField id="wh-addr" label={t('warehouse.address')}>
            <input
              id="wh-addr"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            />
          </FormField>
          <FormField id="wh-lat" label={t('warehouse.latitude')}>
            <input
              id="wh-lat"
              type="number"
              step="any"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            />
          </FormField>
          <FormField id="wh-lng" label={t('warehouse.longitude')}>
            <input
              id="wh-lng"
              type="number"
              step="any"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            />
          </FormField>
          <div className="flex justify-end gap-2 sm:col-span-5">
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
      />
    </div>
  );
}
