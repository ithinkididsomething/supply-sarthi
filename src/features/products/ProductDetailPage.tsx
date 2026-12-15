import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/StateViews';
import { FormField } from '@/components/forms/FormField';
import { PageHeader } from '@/components/navigation/PageHeader';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import { validateBatchDates } from '@/lib/validation/inventory';
import {
  createBatch,
  fetchBatches,
  fetchInventoryOverview,
  fetchProductById,
  fetchStockMovementsPage,
  inventoryKeys,
} from '@/services/inventory.service';
import { fetchBatchExpiryStatuses, integrationKeys } from '@/services/integrations.service';
import { fetchProductShipments, shipmentKeys } from '@/services/shipment.service';

type ProductTab = 'general' | 'batches' | 'stock' | 'movements' | 'shipments' | 'expiry';

export function ProductDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const canWrite = hasPermission(activeRole, 'inventory:write');

  const [tab, setTab] = useState<ProductTab>('general');
  const [batchNumber, setBatchNumber] = useState('');
  const [mfgDate, setMfgDate] = useState('');
  const [expDate, setExpDate] = useState('');
  const [batchErrorKey, setBatchErrorKey] = useState<string | null>(null);

  const productQuery = useQuery({
    queryKey: inventoryKeys.productDetail(id),
    queryFn: () => fetchProductById(id),
    enabled: Boolean(id),
  });

  const batchesQuery = useQuery({
    queryKey: inventoryKeys.batches(orgId, id),
    queryFn: () => fetchBatches(orgId, id),
    enabled: Boolean(orgId && id),
  });

  const stockQuery = useQuery({
    queryKey: ['inventory', 'product-stock', orgId, id],
    queryFn: () => fetchInventoryOverview(orgId, 1, 50, productQuery.data?.sku),
    enabled: Boolean(orgId && productQuery.data?.sku),
  });

  const movementsQuery = useQuery({
    queryKey: inventoryKeys.movements(orgId, 1, id, null),
    queryFn: () => fetchStockMovementsPage({ orgId, productId: id, page: 1, pageSize: 20 }),
    enabled: Boolean(orgId && id),
  });

  const shipmentsQuery = useQuery({
    queryKey: shipmentKeys.byProduct(id),
    queryFn: () => fetchProductShipments(id),
    enabled: Boolean(id && tab === 'shipments'),
  });

  const expiryQuery = useQuery({
    queryKey: integrationKeys.expiry(orgId),
    queryFn: () => fetchBatchExpiryStatuses(orgId),
    enabled: Boolean(orgId && tab === 'expiry'),
  });

  const createBatchMutation = useMutation({
    mutationFn: () =>
      createBatch({
        organization_id: orgId,
        product_id: id,
        batch_number: batchNumber.trim(),
        manufacturing_date: mfgDate || null,
        expiry_date: expDate || null,
      }),
    onSuccess: () => {
      setBatchNumber('');
      setMfgDate('');
      setExpDate('');
      setBatchErrorKey(null);
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.batches(orgId, id) });
    },
    onError: (err) => setBatchErrorKey(mapAppError(err).messageKey),
  });

  const handleBatchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const err = validateBatchDates(mfgDate || null, expDate || null);
    if (err) {
      setBatchErrorKey(err);
      return;
    }
    createBatchMutation.mutate();
  };

  if (productQuery.isLoading) {
    return <LoadingState />;
  }
  if (productQuery.error) {
    return <ErrorState message={t(mapAppError(productQuery.error).messageKey)} />;
  }
  if (!productQuery.data) {
    return <EmptyState />;
  }

  const product = productQuery.data;
  const tabs: readonly ProductTab[] = ['general', 'batches', 'stock', 'movements', 'shipments', 'expiry'];
  const formatStockLoc = (wh: string, loc: string, batch: string) => `${wh} / ${loc} (${batch})`;
  const formatStockQty = (avail: number, onHand: number) => `${avail} / ${onHand}`;
  const formatMove = (type: string, batch: string) => `${type} (${batch})`;

  return (
    <div>
      <PageHeader title={product.name} description={product.sku} />

      <div className="mb-4 flex flex-wrap gap-2 border-b border-[var(--color-border)] pb-2">
        {tabs.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={
              tab === key
                ? 'rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-sm font-medium text-white'
                : 'rounded-md px-3 py-1.5 text-sm text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]'
            }
          >
            {t(`inventory.tabs.${key}`)}
          </button>
        ))}
      </div>

      {tab === 'general' ? (
        <div className="grid gap-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:grid-cols-2">
          <div>
            <div className="text-xs text-[var(--color-text-subtle)]">{t('inventory.sku')}</div>
            <div className="text-sm font-medium">{product.sku}</div>
          </div>
          <div>
            <div className="text-xs text-[var(--color-text-subtle)]">{t('inventory.category')}</div>
            <div className="text-sm font-medium">{product.category}</div>
          </div>
          <div>
            <div className="text-xs text-[var(--color-text-subtle)]">{t('inventory.unit')}</div>
            <div className="text-sm font-medium">{product.unit_of_measurement}</div>
          </div>
          <div>
            <div className="text-xs text-[var(--color-text-subtle)]">{t('inventory.reorderLevel')}</div>
            <div className="text-sm font-medium">{product.reorder_level ?? '-'}</div>
          </div>
        </div>
      ) : null}

      {tab === 'batches' ? (
        <div className="space-y-4">
          {canWrite ? (
            <form
              onSubmit={handleBatchSubmit}
              className="grid gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:grid-cols-4"
            >
              {batchErrorKey ? (
                <div role="alert" className="text-sm text-[var(--color-critical)] sm:col-span-4">
                  {t(batchErrorKey)}
                </div>
              ) : null}
              <FormField id="batch-num" label={t('inventory.batchNumber')} required>
                <input
                  id="batch-num"
                  required
                  value={batchNumber}
                  onChange={(e) => setBatchNumber(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="batch-mfg" label={t('inventory.manufacturingDate')}>
                <input
                  id="batch-mfg"
                  type="date"
                  value={mfgDate}
                  onChange={(e) => setMfgDate(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="batch-exp" label={t('inventory.expiryDate')}>
                <input
                  id="batch-exp"
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
                />
              </FormField>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={createBatchMutation.isPending}
                  className="h-9 rounded-md bg-[var(--color-primary)] px-4 text-sm font-medium text-white"
                >
                  {t('inventory.createBatch')}
                </button>
              </div>
            </form>
          ) : null}
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            {(batchesQuery.data ?? []).length === 0 ? (
              <EmptyState />
            ) : (
              <ul className="divide-y divide-[var(--color-border)] text-sm">
                {(batchesQuery.data ?? []).map((b) => (
                  <li key={b.id} className="flex justify-between py-2">
                    <span className="font-medium">{b.batch_number}</span>
                    <span className="text-[var(--color-text-muted)]">{b.expiry_date ?? '-'}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}

      {tab === 'stock' ? (
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          {(stockQuery.data?.rows ?? []).length === 0 ? (
            <EmptyState />
          ) : (
            <ul className="divide-y divide-[var(--color-border)] text-sm">
              {(stockQuery.data?.rows ?? []).map((row) => (
                <li key={`${row.location_id}-${row.batch_id}`} className="flex justify-between py-2">
                  <span>{formatStockLoc(row.warehouse_name, row.location_code, row.batch_number)}</span>
                  <span className="font-medium">
                    {formatStockQty(row.quantity_available, row.quantity_on_hand)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {tab === 'movements' ? (
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          {(movementsQuery.data?.rows ?? []).length === 0 ? (
            <EmptyState />
          ) : (
            <ul className="divide-y divide-[var(--color-border)] text-sm">
              {(movementsQuery.data?.rows ?? []).map((m) => (
                <li key={m.id} className="flex justify-between py-2">
                  <span>{formatMove(m.movement_type, m.batch_number)}</span>
                  <span className="font-medium">{m.quantity}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {tab === 'shipments' ? (
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          {(shipmentsQuery.data ?? []).length === 0 ? (
            <EmptyState />
          ) : (
            <ul className="divide-y divide-[var(--color-border)] text-sm">
              {(shipmentsQuery.data ?? []).map((link) => (
                <li key={link.id} className="flex justify-between py-2">
                  <span>{link.shipment?.shipment_number ?? link.id}</span>
                  <span className="font-medium">
                    {link.shipment
                      ? t(`logistics.shipmentStatus.${link.shipment.shipment_status}`)
                      : String(link.quantity)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      {tab === 'expiry' ? (
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          {(() => {
            const batchIds = new Set((batchesQuery.data ?? []).map((b) => b.id));
            const matching = (expiryQuery.data ?? []).filter((e) => batchIds.has(e.batch_id));
            if (matching.length === 0) {
              return <EmptyState />;
            }
            const formatExpiry = (status: string, days: number) => `${status} (${days}d)`;
            return (
              <ul className="divide-y divide-[var(--color-border)] text-sm">
                {matching.map((e) => (
                  <li key={e.batch_id} className="flex justify-between py-2">
                    <span>{e.expiry_date ?? e.batch_id}</span>
                    <span className="font-medium">{formatExpiry(e.status, e.days_remaining)}</span>
                  </li>
                ))}
              </ul>
            );
          })()}
        </div>
      ) : null}
    </div>
  );
}
