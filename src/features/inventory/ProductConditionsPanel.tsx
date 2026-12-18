import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Clock, Plus } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { useEntityDrawer } from '@/components/drawer/EntityDrawer';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/StateViews';
import { StatusBadge, type SemanticStatus } from '@/components/feedback/StatusBadge';
import { FormField } from '@/components/forms/FormField';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import { formatDateTime } from '@/lib/utils/formatters';
import {
  fetchBatchExpiryStatuses,
  fetchProductConditions,
  integrationKeys,
  type ProductConditionStatus,
  recordProductCondition,
} from '@/services/integrations.service';
import { fetchProducts, inventoryKeys } from '@/services/inventory.service';
import { fetchLocations, warehouseKeys } from '@/services/warehouse.service';

const CONDITION_SEMANTIC: Record<ProductConditionStatus, SemanticStatus> = {
  normal: 'healthy',
  requires_inspection: 'pending',
  damaged: 'critical',
  quarantined: 'critical',
};

export function ProductConditionsPanel() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole, isDemoSession } = useAuth();
  const { openDrawer } = useEntityDrawer();
  const orgId = activeOrg?.id ?? '';
  const canWrite = hasPermission(activeRole, 'condition:write');

  const [formOpen, setFormOpen] = useState(false);
  const [productId, setProductId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [condition, setCondition] = useState<ProductConditionStatus>('requires_inspection');
  const [quantity, setQuantity] = useState('');
  const [notes, setNotes] = useState('');
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const conditionsQuery = useQuery({
    queryKey: integrationKeys.conditions(orgId),
    queryFn: () => fetchProductConditions(orgId),
    enabled: Boolean(orgId),
  });
  const expiryQuery = useQuery({
    queryKey: integrationKeys.expiry(orgId),
    queryFn: () => fetchBatchExpiryStatuses(orgId),
    enabled: Boolean(orgId),
  });
  const productsQuery = useQuery({
    queryKey: inventoryKeys.products(orgId, 1, ''),
    queryFn: () => fetchProducts(orgId, 1, 100),
    enabled: Boolean(orgId && canWrite && formOpen),
  });
  const locationsQuery = useQuery({
    queryKey: warehouseKeys.locations(orgId, ''),
    queryFn: () => fetchLocations(orgId),
    enabled: Boolean(orgId && canWrite && formOpen),
  });

  const recordMutation = useMutation({
    mutationFn: () =>
      recordProductCondition({
        orgId,
        productId: productId || productsQuery.data?.rows[0]?.id || '',
        locationId: locationId || null,
        condition,
        quantityAffected: quantity ? Number(quantity) : null,
        source: 'manual',
        notes,
      }),
    onSuccess: () => {
      setFormOpen(false);
      setQuantity('');
      setNotes('');
      setErrorKey(null);
      void queryClient.invalidateQueries({ queryKey: integrationKeys.conditions(orgId) });
    },
    onError: (err) => setErrorKey(mapAppError(err).messageKey),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    recordMutation.mutate();
  };

  const formatExpiryLine = (date: string | null, days: number) =>
    `${date ?? '-'} · ${t('conditions.daysRemaining', { days })}`;
  const formatSourceLine = (source: string, observedAt: string) =>
    `${source} · ${formatDateTime(observedAt, i18n.language)}`;

  return (
    <div className="space-y-6">
      {/* Expiry Subsystem Feed (read-only boundary for Taha's expiry subsystem) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="h-4 w-4 text-[var(--color-warning)]" aria-hidden="true" />
            <span>{t('conditions.expiryTitle')}</span>
          </CardTitle>
          <CardDescription>{t('conditions.expiryDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          {expiryQuery.isLoading ? (
            <LoadingState />
          ) : expiryQuery.error ? (
            <ErrorState
              message={t(mapAppError(expiryQuery.error).messageKey)}
              onRetry={() => void expiryQuery.refetch()}
            />
          ) : (expiryQuery.data ?? []).length === 0 ? (
            <EmptyState description={t('conditions.expiryEmpty')} />
          ) : (
            <div className="divide-y divide-[var(--color-border)] text-sm">
              {(expiryQuery.data ?? []).map((row) => (
                <div key={row.batch_id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <div className="font-mono text-xs font-semibold text-[var(--color-text)]">
                      {row.batch_id}
                    </div>
                    <div className="text-xs text-[var(--color-text-muted)]">
                      {formatExpiryLine(row.expiry_date, row.days_remaining)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="neutral">{row.source_version}</Badge>
                    <StatusBadge
                      status={
                        row.status === 'expired'
                          ? 'critical'
                          : row.status === 'expiring_soon'
                            ? 'pending'
                            : 'healthy'
                      }
                      label={t(`expiryStatus.${row.status}`)}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Product Condition Observations */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-[var(--color-critical)]" aria-hidden="true" />
              <span>{t('conditions.title')}</span>
            </CardTitle>
            <CardDescription>{t('conditions.description')}</CardDescription>
          </div>
          {canWrite ? (
            <Button size="sm" onClick={() => setFormOpen((prev) => !prev)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('conditions.recordAction')}
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          {formOpen && canWrite ? (
            <form
              onSubmit={handleSubmit}
              className="grid gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)]/50 p-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              {errorKey ? (
                <div
                  role="alert"
                  className="col-span-full rounded-md border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-xs text-[var(--color-critical)]"
                >
                  {t(errorKey)}
                </div>
              ) : null}
              <FormField id="cond-product" label={t('conditions.fields.product')} required>
                <select
                  id="cond-product"
                  value={productId || productsQuery.data?.rows[0]?.id || ''}
                  onChange={(e) => setProductId(e.target.value)}
                  className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                >
                  {(productsQuery.data?.rows ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField id="cond-location" label={t('conditions.fields.location')}>
                <select
                  id="cond-location"
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                >
                  <option value="">{t('conditions.fields.anyLocation')}</option>
                  {(locationsQuery.data ?? []).map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.location_code}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField id="cond-status" label={t('conditions.fields.condition')} required>
                <select
                  id="cond-status"
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as ProductConditionStatus)}
                  className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                >
                  <option value="normal">{t('conditions.status.normal')}</option>
                  <option value="requires_inspection">
                    {t('conditions.status.requires_inspection')}
                  </option>
                  <option value="damaged">{t('conditions.status.damaged')}</option>
                  <option value="quarantined">{t('conditions.status.quarantined')}</option>
                </select>
              </FormField>
              <FormField id="cond-qty" label={t('conditions.fields.quantity')}>
                <input
                  id="cond-qty"
                  type="number"
                  min={0}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                />
              </FormField>
              <FormField id="cond-notes" label={t('conditions.fields.notes')}>
                <input
                  id="cond-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                />
              </FormField>
              <div className="flex flex-wrap items-end gap-2">
                {isDemoSession ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      const firstProd = productsQuery.data?.rows[0]?.id ?? '';
                      const firstLoc = locationsQuery.data?.[0]?.id ?? '';
                      if (firstProd) setProductId(firstProd);
                      if (firstLoc) setLocationId(firstLoc);
                      setCondition('requires_inspection');
                      setQuantity('12');
                      setNotes('Outer packaging corner dent flagged during bay inspection');
                    }}
                  >
                    {t('demoTools.prefill')}
                  </Button>
                ) : null}
                <Button type="submit" isLoading={recordMutation.isPending}>
                  {t('actions.save')}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>
                  {t('actions.cancel')}
                </Button>
              </div>
            </form>
          ) : null}

          {conditionsQuery.isLoading ? (
            <LoadingState />
          ) : conditionsQuery.error ? (
            <ErrorState
              message={t(mapAppError(conditionsQuery.error).messageKey)}
              onRetry={() => void conditionsQuery.refetch()}
            />
          ) : (conditionsQuery.data ?? []).length === 0 ? (
            <EmptyState description={t('conditions.empty')} />
          ) : (
            <div className="divide-y divide-[var(--color-border)] text-sm">
              {(conditionsQuery.data ?? []).map((row) => (
                <div key={row.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openDrawer('product', row.product_id)}
                        className="cursor-pointer font-semibold text-[var(--color-primary)] hover:underline"
                      >
                        {row.product_name || row.sku || row.product_id}
                      </button>
                      {row.location_code ? (
                        <Badge variant="neutral">{row.location_code}</Badge>
                      ) : null}
                      {row.quantity_affected !== null ? (
                        <span className="text-xs text-[var(--color-text-muted)]">
                          {t('conditions.qtyAffected', { count: row.quantity_affected })}
                        </span>
                      ) : null}
                    </div>
                    {row.notes ? (
                      <p className="text-xs text-[var(--color-text-muted)]">{row.notes}</p>
                    ) : null}
                    <div className="text-[11px] text-[var(--color-text-subtle)]">
                      {formatSourceLine(row.source, row.observed_at)}
                    </div>
                  </div>
                  <StatusBadge
                    status={CONDITION_SEMANTIC[row.condition]}
                    label={t(`conditions.status.${row.condition}`)}
                  />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
