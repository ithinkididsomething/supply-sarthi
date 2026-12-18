import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MoreHorizontal, Pencil } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { FormField } from '@/components/forms/FormField';
import { PageHeader } from '@/components/navigation/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { Dialog } from '@/components/ui/Dialog';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import {
  createProduct,
  fetchInventoryOverview,
  fetchProducts,
  inventoryKeys,
  type ProductRow,
  updateProduct,
} from '@/services/inventory.service';

export function ProductsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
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
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [disableTarget, setDisableTarget] = useState<ProductRow | null>(null);
  const [reorderTarget, setReorderTarget] = useState<ProductRow | null>(null);
  const [reorderInput, setReorderInput] = useState('');
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const onMouseDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [openMenuId]);

  const productsQuery = useQuery({
    queryKey: inventoryKeys.products(orgId, page, search),
    queryFn: () => fetchProducts(orgId, page, 20, search),
    enabled: Boolean(orgId),
  });

  const stockSummaryQuery = useQuery({
    queryKey: [...inventoryKeys.overview(orgId, 1, ''), 'product-totals'] as const,
    queryFn: () => fetchInventoryOverview(orgId, 1, 500),
    enabled: Boolean(orgId),
  });

  const stockByProduct = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const row of stockSummaryQuery.data?.rows ?? []) {
      totals[row.product_id] = (totals[row.product_id] ?? 0) + Number(row.quantity_on_hand ?? 0);
    }
    return totals;
  }, [stockSummaryQuery.data?.rows]);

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
      setDisableTarget(null);
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
    },
  });

  const reorderMutation = useMutation({
    mutationFn: () => {
      if (!reorderTarget) throw new Error('No product selected');
      const val = reorderInput.trim() === '' ? null : Number(reorderInput);
      return updateProduct(reorderTarget.id, { reorder_level: val });
    },
    onSuccess: () => {
      setReorderTarget(null);
      setReorderInput('');
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  const openReorderEditor = (row: ProductRow) => {
    setOpenMenuId(null);
    setReorderTarget(row);
    setReorderInput(row.reorder_level !== null ? String(row.reorder_level) : '');
  };

  const columns: DataTableColumn<ProductRow>[] = [
    { key: 'sku', header: t('inventory.sku'), render: (r) => <span className="font-mono text-xs">{r.sku}</span> },
    {
      key: 'name',
      header: t('inventory.name'),
      render: (r) => (
        <Link
          to={`/inventory/products/${r.id}`}
          onClick={(e) => e.stopPropagation()}
          className="font-medium text-[var(--color-primary)] hover:underline"
        >
          {r.name}
        </Link>
      ),
    },
    {
      key: 'barcode',
      header: t('inventory.barcodeColumn'),
      render: (r) =>
        r.barcode ? (
          <span className="font-mono text-xs text-[var(--color-text)]">{r.barcode}</span>
        ) : (
          <span className="text-xs text-[var(--color-text-subtle)]">{t('inventory.notSet')}</span>
        ),
    },
    {
      key: 'onHand',
      header: t('inventory.stockOnHand'),
      render: (r) => {
        const onHand = stockByProduct[r.id] ?? 0;
        const isLow = r.reorder_level !== null && onHand < r.reorder_level;
        return (
          <div className="inline-flex items-center gap-2">
            <span className="font-medium">{String(onHand)}</span>
            {isLow ? (
              <span className="rounded-full border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-warning)]">
                {t('inventory.lowStockChip')}
              </span>
            ) : null}
          </div>
        );
      },
    },
    { key: 'category', header: t('inventory.category'), render: (r) => r.category },
    {
      key: 'reorder',
      header: t('inventory.reorderLevel'),
      render: (r) =>
        r.reorder_level !== null ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (canWrite) openReorderEditor(r);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-[var(--color-text)] hover:text-[var(--color-primary)]"
          >
            <span>{String(r.reorder_level)}</span>
            {canWrite ? <Pencil className="h-3 w-3 text-[var(--color-text-subtle)]" aria-hidden="true" /> : null}
          </button>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (canWrite) openReorderEditor(r);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--color-text-subtle)] hover:text-[var(--color-primary)]"
          >
            <span>{t('inventory.notSet')}</span>
            {canWrite ? <Pencil className="h-3 w-3" aria-hidden="true" /> : null}
          </button>
        ),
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
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader
        title={t('inventory.productsTitle')}
        description={t('inventory.productsDescription')}
        actions={
          canWrite ? (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="cursor-pointer rounded-md bg-[var(--color-primary)] px-3.5 py-2 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)]"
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

      <div ref={menuContainerRef}>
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
          onRowClick={(row) => navigate(`/inventory/products/${row.id}`)}
          rowClassName={(row) => {
            const onHand = stockByProduct[row.id] ?? 0;
            return row.reorder_level !== null && onHand < row.reorder_level
              ? 'border-l-[3px] border-l-amber-500 bg-amber-500/5'
              : undefined;
          }}
          rowActions={(row) => {
            const isOpen = openMenuId === row.id;
            return (
              <div className="relative inline-flex justify-end" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  aria-label={t('inventory.productRowActions')}
                  aria-expanded={isOpen}
                  aria-haspopup="menu"
                  onClick={() => setOpenMenuId((prev) => (prev === row.id ? null : row.id))}
                  className="cursor-pointer rounded-md p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text)]"
                >
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                </button>
                {isOpen ? (
                  <div
                    role="menu"
                    className="absolute right-0 top-full z-[var(--z-modal)] mt-1 w-44 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-1 text-left shadow-[var(--shadow-lg)]"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuId(null);
                        navigate(`/inventory/products/${row.id}`);
                      }}
                      className="flex w-full cursor-pointer items-center rounded-md px-3 py-2 text-xs text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                    >
                      {t('inventory.viewDetails')}
                    </button>
                    {canWrite ? (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => openReorderEditor(row)}
                          className="flex w-full cursor-pointer items-center rounded-md px-3 py-2 text-xs text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                        >
                          {t('inventory.editReorderLevel')}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuId(null);
                            if (row.is_active) {
                              setDisableTarget(row);
                            } else {
                              toggleMutation.mutate(row);
                            }
                          }}
                          className="flex w-full cursor-pointer items-center rounded-md border-t border-[var(--color-border)] px-3 py-2 text-xs text-[var(--color-critical)] hover:bg-[var(--color-critical-bg)]/50"
                        >
                          {row.is_active ? t('settings.disableMember') : t('settings.enableMember')}
                        </button>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          }}
        />
      </div>

      <Dialog
        open={Boolean(disableTarget)}
        onClose={() => setDisableTarget(null)}
        title={t('inventory.confirmDisableProductTitle')}
        description={t('inventory.confirmDisableProductDescription', {
          name: disableTarget?.name ?? '',
        })}
      >
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDisableTarget(null)}
            className="cursor-pointer rounded-md border border-[var(--color-border)] px-3.5 py-2 text-sm text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
          >
            {t('actions.cancel')}
          </button>
          <button
            type="button"
            disabled={toggleMutation.isPending}
            onClick={() => {
              if (disableTarget) {
                toggleMutation.mutate(disableTarget);
              }
            }}
            className="cursor-pointer rounded-md bg-[var(--color-critical)] px-3.5 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            {t('settings.disableMember')}
          </button>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(reorderTarget)}
        onClose={() => setReorderTarget(null)}
        title={t('inventory.editReorderLevel')}
        description={reorderTarget?.name}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            reorderMutation.mutate();
          }}
          className="space-y-4"
        >
          <FormField id="edit-reorder-input" label={t('inventory.reorderLevel')}>
            <input
              id="edit-reorder-input"
              type="number"
              min={0}
              value={reorderInput}
              placeholder={t('inventory.notSet')}
              onChange={(e) => setReorderInput(e.target.value)}
              className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReorderTarget(null)}
              className="cursor-pointer rounded-md border border-[var(--color-border)] px-3.5 py-2 text-sm"
            >
              {t('actions.cancel')}
            </button>
            <button
              type="submit"
              disabled={reorderMutation.isPending}
              className="cursor-pointer rounded-md bg-[var(--color-primary)] px-3.5 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {t('actions.save')}
            </button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
