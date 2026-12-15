import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { FormField } from '@/components/forms/FormField';
import { PageHeader } from '@/components/navigation/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import {
  createProduct,
  fetchProducts,
  inventoryKeys,
  type ProductRow,
  updateProduct,
} from '@/services/inventory.service';

export function ProductsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const canWrite = hasPermission(activeRole, 'inventory:write');

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('General');
  const [unit, setUnit] = useState('unit');
  const [reorderLevel, setReorderLevel] = useState('');
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);

  const productsQuery = useQuery({
    queryKey: inventoryKeys.products(orgId, page, search),
    queryFn: () => fetchProducts(orgId, page, 20, search),
    enabled: Boolean(orgId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createProduct({
        organization_id: orgId,
        sku: sku.trim(),
        name: name.trim(),
        category: category.trim() || 'General',
        unit_of_measurement: unit.trim() || 'unit',
        reorder_level: reorderLevel.trim() ? Number(reorderLevel) : null,
      }),
    onSuccess: () => {
      setShowCreate(false);
      setSku('');
      setName('');
      setReorderLevel('');
      setFormErrorKey(null);
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
    },
    onError: (err) => setFormErrorKey(mapAppError(err).messageKey),
  });

  const toggleMutation = useMutation({
    mutationFn: (row: ProductRow) => updateProduct(row.id, { is_active: !row.is_active }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  const columns: DataTableColumn<ProductRow>[] = [
    { key: 'sku', header: t('inventory.sku'), render: (r) => r.sku },
    {
      key: 'name',
      header: t('inventory.name'),
      render: (r) => (
        <Link
          to={`/inventory/products/${r.id}`}
          className="font-medium text-[var(--color-primary)] hover:underline"
        >
          {r.name}
        </Link>
      ),
    },
    { key: 'category', header: t('inventory.category'), render: (r) => r.category },
    { key: 'unit', header: t('inventory.unit'), render: (r) => r.unit_of_measurement },
    {
      key: 'reorder',
      header: t('inventory.reorderLevel'),
      render: (r) => (r.reorder_level !== null ? String(r.reorder_level) : '-'),
    },
    {
      key: 'status',
      header: t('settings.memberStatus'),
      render: (r) => (
        <StatusBadge
          status={r.is_active ? 'healthy' : 'inactive'}
          label={r.is_active ? t('inventory.active') : t('inventory.inactive')}
        />
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={t('inventory.productsTitle')}
        description={t('inventory.productsDescription')}
        actions={
          canWrite ? (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="rounded-md bg-[var(--color-primary)] px-3.5 py-2 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)]"
            >
              {t('inventory.addProduct')}
            </button>
          ) : null
        }
      />

      {showCreate ? (
        <form
          onSubmit={handleSubmit}
          className="mb-6 grid gap-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:grid-cols-5"
        >
          {formErrorKey ? (
            <div role="alert" className="text-sm text-[var(--color-critical)] sm:col-span-5">
              {t(formErrorKey)}
            </div>
          ) : null}
          <FormField id="prod-sku" label={t('inventory.sku')} required>
            <input
              id="prod-sku"
              required
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            />
          </FormField>
          <FormField id="prod-name" label={t('inventory.name')} required>
            <input
              id="prod-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            />
          </FormField>
          <FormField id="prod-cat" label={t('inventory.category')}>
            <input
              id="prod-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            />
          </FormField>
          <FormField id="prod-unit" label={t('inventory.unit')}>
            <input
              id="prod-unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            />
          </FormField>
          <FormField id="prod-reorder" label={t('inventory.reorderLevel')}>
            <input
              id="prod-reorder"
              type="number"
              min={0}
              value={reorderLevel}
              onChange={(e) => setReorderLevel(e.target.value)}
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
        rows={productsQuery.data?.rows ?? []}
        columns={columns}
        getRowId={(r) => r.id}
        isLoading={productsQuery.isLoading}
        errorMessage={productsQuery.error ? t(mapAppError(productsQuery.error).messageKey) : undefined}
        onRetry={() => void productsQuery.refetch()}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        page={page}
        pageSize={20}
        totalCount={productsQuery.data?.total ?? 0}
        onPageChange={setPage}
        rowActions={
          canWrite
            ? (row) => (
                <button
                  type="button"
                  onClick={() => toggleMutation.mutate(row)}
                  className="rounded-md border border-[var(--color-border)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--color-surface-muted)]"
                >
                  {row.is_active ? t('settings.disableMember') : t('settings.enableMember')}
                </button>
              )
            : undefined
        }
      />
    </div>
  );
}
