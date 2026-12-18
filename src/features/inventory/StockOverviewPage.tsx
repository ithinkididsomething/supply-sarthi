import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, MoreHorizontal, QrCode } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { useEntityDrawer } from '@/components/drawer/EntityDrawer';
import { FormField } from '@/components/forms/FormField';
import { PageHeader } from '@/components/navigation/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import {
  generateOperationId,
  validateNonZeroDelta,
  validatePositiveQty,
  validateReason,
} from '@/lib/validation/inventory';
import {
  adjustStock,
  fetchBatches,
  fetchInventoryOverview,
  fetchProducts,
  inventoryKeys,
  type InventoryOverviewRow,
  receiveStock,
  transferStock,
} from '@/services/inventory.service';
import { fetchLocations, warehouseKeys } from '@/services/warehouse.service';

type ActiveAction = 'receive' | 'transfer' | 'adjust' | null;

export function StockOverviewPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole, isDemoSession } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const canWrite = hasPermission(activeRole, 'inventory:write');
  const canAdjust = hasPermission(activeRole, 'inventory:adjust');
  const [searchParams] = useSearchParams();
  const { openDrawer } = useEntityDrawer();

  const initialActionParam = searchParams.get('action');
  const initialAction: ActiveAction =
    initialActionParam === 'receive' ||
    initialActionParam === 'transfer' ||
    initialActionParam === 'adjust'
      ? initialActionParam
      : null;

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [action, setAction] = useState<ActiveAction>(initialAction);
  const [splitMenuOpen, setSplitMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const splitMenuRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const operationIdRef = useRef<string>(generateOperationId());

  useEffect(() => {
    if (!splitMenuOpen && !moreMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (splitMenuOpen && splitMenuRef.current && !splitMenuRef.current.contains(target)) {
        setSplitMenuOpen(false);
      }
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [splitMenuOpen, moreMenuOpen]);

  const [productId, setProductId] = useState(() => searchParams.get('productId') ?? '');
  const [batchId, setBatchId] = useState('');
  const [locationId, setLocationId] = useState(() => searchParams.get('locationId') ?? '');
  const [destLocationId, setDestLocationId] = useState('');
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState('');
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);

  const overviewQuery = useQuery({
    queryKey: inventoryKeys.overview(orgId, page, search),
    queryFn: () => fetchInventoryOverview(orgId, page, 20, search),
    enabled: Boolean(orgId),
  });

  const productsQuery = useQuery({
    queryKey: inventoryKeys.products(orgId, 1, ''),
    queryFn: () => fetchProducts(orgId, 1, 100),
    enabled: Boolean(orgId && action),
  });

  const batchesQuery = useQuery({
    queryKey: inventoryKeys.batches(orgId, productId || undefined),
    queryFn: () => fetchBatches(orgId, productId || undefined),
    enabled: Boolean(orgId && action),
  });

  const locationsQuery = useQuery({
    queryKey: warehouseKeys.locations(orgId),
    queryFn: () => fetchLocations(orgId),
    enabled: Boolean(orgId && action),
  });

  const openAction = (next: ActiveAction) => {
    operationIdRef.current = generateOperationId();
    setFormErrorKey(null);
    setAction(next);
  };

  const invalidateInventory = () => {
    void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
    void queryClient.invalidateQueries({ queryKey: warehouseKeys.all });
  };

  const receiveMutation = useMutation({
    mutationFn: () =>
      receiveStock({
        productId: productId || productsQuery.data?.rows[0]?.id || '',
        batchId: batchId || batchesQuery.data?.[0]?.id || '',
        locationId: locationId || locationsQuery.data?.[0]?.id || '',
        quantity: Number(qty),
        operationId: operationIdRef.current,
        reason,
      }),
    onSuccess: () => {
      setAction(null);
      setQty('');
      setReason('');
      invalidateInventory();
    },
    onError: (err) => setFormErrorKey(mapAppError(err).messageKey),
  });

  const transferMutation = useMutation({
    mutationFn: () =>
      transferStock({
        sourceLocationId: locationId || locationsQuery.data?.[0]?.id || '',
        destinationLocationId: destLocationId || locationsQuery.data?.[1]?.id || '',
        batchId: batchId || batchesQuery.data?.[0]?.id || '',
        quantity: Number(qty),
        operationId: operationIdRef.current,
        reason,
      }),
    onSuccess: () => {
      setAction(null);
      setQty('');
      setReason('');
      invalidateInventory();
    },
    onError: (err) => setFormErrorKey(mapAppError(err).messageKey),
  });

  const adjustMutation = useMutation({
    mutationFn: () =>
      adjustStock({
        locationId: locationId || locationsQuery.data?.[0]?.id || '',
        batchId: batchId || batchesQuery.data?.[0]?.id || '',
        delta: Number(qty),
        operationId: operationIdRef.current,
        reason: reason.trim(),
      }),
    onSuccess: () => {
      setAction(null);
      setQty('');
      setReason('');
      invalidateInventory();
    },
    onError: (err) => setFormErrorKey(mapAppError(err).messageKey),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormErrorKey(null);
    const num = Number(qty);
    if (action === 'adjust') {
      const err = validateNonZeroDelta(num) ?? validateReason(reason);
      if (err) {
        setFormErrorKey(err);
        return;
      }
      adjustMutation.mutate();
      return;
    }

    const err = validatePositiveQty(num);
    if (err) {
      setFormErrorKey(err);
      return;
    }
    if (action === 'receive') {
      receiveMutation.mutate();
    } else if (action === 'transfer') {
      transferMutation.mutate();
    }
  };

  const columns: DataTableColumn<InventoryOverviewRow>[] = [
    { key: 'sku', header: t('inventory.sku'), render: (r) => r.sku },
    {
      key: 'product',
      header: t('inventory.name'),
      render: (r) => (
        <button
          type="button"
          onClick={() => openDrawer('product', r.product_id)}
          className="cursor-pointer font-medium text-[var(--color-primary)] hover:underline"
        >
          {r.product_name}
        </button>
      ),
    },
    { key: 'warehouse', header: t('inventory.warehouse'), render: (r) => r.warehouse_name },
    { key: 'location', header: t('inventory.location'), render: (r) => r.location_code },
    { key: 'batch', header: t('inventory.batchNumber'), render: (r) => r.batch_number },
    { key: 'onHand', header: t('inventory.onHand'), render: (r) => String(r.quantity_on_hand) },
    { key: 'reserved', header: t('inventory.reserved'), render: (r) => String(r.quantity_reserved) },
    {
      key: 'available',
      header: t('inventory.available'),
      render: (r) => String(r.quantity_available),
    },
    { key: 'incoming', header: t('inventory.incoming'), render: (r) => String(r.quantity_incoming) },
  ];

  const formatProductOption = (sku: string, name: string) => `${sku} - ${name}`;
  const formatLocationOption = (locCode: string, locName: string) => `${locCode} (${locName})`;

  return (
    <div>
      <PageHeader
        title={t('inventory.stockTitle')}
        description={t('inventory.stockDescription')}
        actions={
          canWrite ? (
            <div className="flex flex-wrap items-center gap-2">
              <div ref={splitMenuRef} className="relative inline-flex rounded-md shadow-xs">
                <button
                  type="button"
                  onClick={() => {
                    setSplitMenuOpen(false);
                    openAction('receive');
                  }}
                  className="cursor-pointer rounded-l-md bg-[var(--color-primary)] px-3.5 py-1.5 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)]"
                >
                  {t('inventory.receiveStock')}
                </button>
                <button
                  type="button"
                  aria-label={t('inventory.moreReceiveOptions')}
                  aria-expanded={splitMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setSplitMenuOpen((prev) => !prev);
                  }}
                  className="cursor-pointer rounded-r-md border-l border-white/25 bg-[var(--color-primary)] px-2 py-1.5 text-white hover:bg-[var(--color-primary-hover)]"
                >
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </button>
                {splitMenuOpen ? (
                  <div
                    role="menu"
                    className="absolute right-0 top-full z-[var(--z-modal)] mt-1.5 w-48 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-1 shadow-[var(--shadow-md)]"
                  >
                    <Link
                      role="menuitem"
                      to="/scan?mode=receive"
                      onClick={() => setSplitMenuOpen(false)}
                      className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                    >
                      <QrCode className="h-4 w-4 text-[var(--color-text-muted)]" aria-hidden="true" />
                      <span>{t('cvCapture.scanToReceive')}</span>
                    </Link>
                  </div>
                ) : null}
              </div>

              <div ref={moreMenuRef} className="relative">
                <button
                  type="button"
                  aria-expanded={moreMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => {
                    setSplitMenuOpen(false);
                    setMoreMenuOpen((prev) => !prev);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                >
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  <span>{t('inventory.moreActions')}</span>
                </button>
                {moreMenuOpen ? (
                  <div
                    role="menu"
                    className="absolute right-0 top-full z-[var(--z-modal)] mt-1.5 w-44 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-1 shadow-[var(--shadow-md)]"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        openAction('transfer');
                      }}
                      className="flex w-full cursor-pointer items-center rounded-md px-3 py-2 text-left text-sm text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                    >
                      {t('inventory.transferStock')}
                    </button>
                    {canAdjust ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          openAction('adjust');
                        }}
                        className="flex w-full cursor-pointer items-center rounded-md px-3 py-2 text-left text-sm text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                      >
                        {t('inventory.adjustStock')}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null
        }
      />

      {action ? (
        <form
          onSubmit={handleSubmit}
          className="mb-6 grid gap-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:grid-cols-3"
        >
          {formErrorKey ? (
            <div role="alert" className="text-sm text-[var(--color-critical)] sm:col-span-3">
              {t(formErrorKey)}
            </div>
          ) : null}

          {action === 'receive' ? (
            <FormField id="op-prod" label={t('inventory.name')} required>
              <select
                id="op-prod"
                value={productId || productsQuery.data?.rows[0]?.id || ''}
                onChange={(e) => setProductId(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
              >
                {(productsQuery.data?.rows ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {formatProductOption(p.sku, p.name)}
                  </option>
                ))}
              </select>
            </FormField>
          ) : null}

          <FormField id="op-batch" label={t('inventory.batch')} required>
            <select
              id="op-batch"
              value={batchId || batchesQuery.data?.[0]?.id || ''}
              onChange={(e) => setBatchId(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            >
              {(batchesQuery.data ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batch_number}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            id="op-loc"
            label={action === 'transfer' ? t('inventory.sourceLocation') : t('inventory.location')}
            required
          >
            <select
              id="op-loc"
              value={locationId || locationsQuery.data?.[0]?.id || ''}
              onChange={(e) => setLocationId(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            >
              {(locationsQuery.data ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {formatLocationOption(l.location_code, l.location_name)}
                </option>
              ))}
            </select>
          </FormField>

          {action === 'transfer' ? (
            <FormField id="op-dest" label={t('inventory.destinationLocation')} required>
              <select
                id="op-dest"
                value={destLocationId || locationsQuery.data?.[1]?.id || ''}
                onChange={(e) => setDestLocationId(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
              >
                {(locationsQuery.data ?? []).map((l) => (
                  <option key={l.id} value={l.id}>
                    {formatLocationOption(l.location_code, l.location_name)}
                  </option>
                ))}
              </select>
            </FormField>
          ) : null}

          <FormField
            id="op-qty"
            label={action === 'adjust' ? t('inventory.delta') : t('inventory.quantity')}
            required
          >
            <input
              id="op-qty"
              type="number"
              step="any"
              required
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            />
          </FormField>

          <FormField id="op-reason" label={t('inventory.reason')} required={action === 'adjust'}>
            <input
              id="op-reason"
              required={action === 'adjust'}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
            />
          </FormField>

          <div className="flex flex-wrap justify-end gap-2 sm:col-span-3">
            {isDemoSession ? (
              <button
                type="button"
                onClick={() => {
                  const p = productsQuery.data?.rows[0]?.id ?? '';
                  const b = batchesQuery.data?.[0]?.id ?? '';
                  const l1 = locationsQuery.data?.[0]?.id ?? '';
                  const l2 = locationsQuery.data?.[1]?.id ?? l1;
                  if (p) setProductId(p);
                  if (b) setBatchId(b);
                  if (l1) setLocationId(l1);
                  if (l2) setDestLocationId(l2);
                  setQty(action === 'adjust' ? '-5' : '25');
                  setReason(
                    action === 'receive'
                      ? 'Demo inbound dock delivery'
                      : action === 'transfer'
                        ? 'Demo cold-bay rebalance'
                        : 'Demo cycle count reconciliation',
                  );
                }}
                className="cursor-pointer rounded-md border border-[var(--color-primary)]/40 bg-[var(--color-primary-subtle)] px-3 py-1.5 text-sm font-medium text-[var(--color-primary)]"
              >
                {t('demoTools.prefill')}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setAction(null)}
              className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm"
            >
              {t('actions.cancel')}
            </button>
            <button
              type="submit"
              disabled={
                receiveMutation.isPending || transferMutation.isPending || adjustMutation.isPending
              }
              className="rounded-md bg-[var(--color-primary)] px-3.5 py-1.5 text-sm font-medium text-white"
            >
              {t('actions.confirm')}
            </button>
          </div>
        </form>
      ) : null}

      <DataTable
        rows={overviewQuery.data?.rows ?? []}
        columns={columns}
        getRowId={(r) => `${r.location_id}-${r.batch_id}`}
        isLoading={overviewQuery.isLoading}
        errorMessage={overviewQuery.error ? t(mapAppError(overviewQuery.error).messageKey) : undefined}
        onRetry={() => void overviewQuery.refetch()}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        page={page}
        pageSize={20}
        totalCount={overviewQuery.data?.total ?? 0}
        onPageChange={setPage}
        emptyTitle={t('inventory.emptyStockTitle')}
        emptyDescription={t('inventory.emptyStockDescription')}
        emptyAction={
          canWrite ? (
            <Link
              to="/scan?mode=receive"
              className="inline-flex items-center gap-2 rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)]"
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              <span>{t('cvCapture.scanToReceive')}</span>
            </Link>
          ) : undefined
        }
      />
    </div>
  );
}
