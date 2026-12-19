import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/StateViews';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { FormField } from '@/components/forms/FormField';
import { PageHeader } from '@/components/navigation/PageHeader';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import { generateOperationId, validatePositiveQty } from '@/lib/validation/inventory';
import {
  canCancelShipment,
  canTransitionShipment,
  isVehicleEligibleForShipment,
  SHIPMENT_LIFECYCLE_STEPS,
} from '@/lib/validation/logistics';
import {
  fetchBatches,
  fetchProducts,
  inventoryKeys,
} from '@/services/inventory.service';
import {
  addShipmentItem,
  assignVehicle,
  dispatchShipment,
  fetchShipmentDetail,
  markShipmentReady,
  removeShipmentItem,
  shipmentKeys,
  transitionShipment,
} from '@/services/shipment.service';
import { fetchVehicles, vehicleKeys } from '@/services/vehicle.service';
import { DeliveryLocationSharingPanel } from './DeliveryLocationSharingPanel';

export function ShipmentDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const canWrite = hasPermission(activeRole, 'logistics:write');

  const dispatchOpIdRef = useRef<string>(generateOperationId());
  const [productId, setProductId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [qty, setQty] = useState('');
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [detailTransportMode, setDetailTransportMode] = useState<'internal' | 'external'>('external');
  const [confirmDispatch, setConfirmDispatch] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: shipmentKeys.detail(id),
    queryFn: () => fetchShipmentDetail(id),
    enabled: Boolean(id),
  });

  const shipment = detailQuery.data?.shipment ?? null;
  const items = detailQuery.data?.items ?? [];
  const history = detailQuery.data?.history ?? [];

  const productsQuery = useQuery({
    queryKey: inventoryKeys.products(orgId, 1, ''),
    queryFn: () => fetchProducts(orgId, 1, 100),
    enabled: Boolean(orgId && shipment?.shipment_status === 'draft'),
  });

  const batchesQuery = useQuery({
    queryKey: inventoryKeys.batches(orgId, productId || undefined),
    queryFn: () => fetchBatches(orgId, productId || undefined),
    enabled: Boolean(orgId && shipment?.shipment_status === 'draft'),
  });

  const vehiclesQuery = useQuery({
    queryKey: vehicleKeys.list(orgId, 1, ''),
    queryFn: () => fetchVehicles(orgId, 1, 100),
    enabled: Boolean(orgId && shipment?.shipment_status === 'ready'),
  });

  const invalidateAll = () => {
    setErrorKey(null);
    void queryClient.invalidateQueries({ queryKey: shipmentKeys.all });
    void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
    void queryClient.invalidateQueries({ queryKey: vehicleKeys.all });
  };

  const addItemMutation = useMutation({
    mutationFn: () =>
      addShipmentItem({
        shipmentId: id,
        productId: productId || productsQuery.data?.rows[0]?.id || '',
        batchId: batchId || batchesQuery.data?.[0]?.id || '',
        quantity: Number(qty),
      }),
    onSuccess: () => {
      setQty('');
      invalidateAll();
    },
    onError: (err) => setErrorKey(mapAppError(err).messageKey),
  });

  const removeItemMutation = useMutation({
    mutationFn: (itemId: string) => removeShipmentItem(id, itemId),
    onSuccess: invalidateAll,
    onError: (err) => setErrorKey(mapAppError(err).messageKey),
  });

  const readyMutation = useMutation({
    mutationFn: () => markShipmentReady(id),
    onSuccess: invalidateAll,
    onError: (err) => setErrorKey(mapAppError(err).messageKey),
  });

  const assignMutation = useMutation({
    mutationFn: (vehId: string) => assignVehicle(id, vehId),
    onSuccess: invalidateAll,
    onError: (err) => setErrorKey(mapAppError(err).messageKey),
  });

  const dispatchMutation = useMutation({
    mutationFn: () => dispatchShipment(id, dispatchOpIdRef.current),
    onSuccess: () => {
      setConfirmDispatch(false);
      invalidateAll();
    },
    onError: (err) => {
      setConfirmDispatch(false);
      setErrorKey(mapAppError(err).messageKey);
    },
  });

  const transitionMutation = useMutation({
    mutationFn: (
      rpcName:
        | 'mark_in_transit'
        | 'mark_delivery_failed'
        | 'retry_delivery'
        | 'deliver_shipment'
        | 'cancel_shipment',
    ) => transitionShipment(rpcName, id),
    onSuccess: () => {
      setConfirmCancel(false);
      invalidateAll();
    },
    onError: (err) => {
      setConfirmCancel(false);
      setErrorKey(mapAppError(err).messageKey);
    },
  });

  if (detailQuery.isLoading) {
    return <LoadingState />;
  }
  if (detailQuery.error) {
    return <ErrorState message={t(mapAppError(detailQuery.error).messageKey)} />;
  }
  if (!shipment) {
    return <EmptyState />;
  }

  const totalQty = items.reduce((sum, item) => sum + Number(item.quantity), 0);
  const eligibleVehicles = (vehiclesQuery.data?.rows ?? []).filter((v) =>
    isVehicleEligibleForShipment(v.operational_status, v.capacity, totalQty),
  );

  const handleAddItem = (e: FormEvent) => {
    e.preventDefault();
    const err = validatePositiveQty(Number(qty));
    if (err) {
      setErrorKey(err);
      return;
    }
    addItemMutation.mutate();
  };

  const formatItemLine = (sku: string | undefined, name: string | undefined, batch: string | undefined, q: number) =>
    `${sku ?? ''} ${name ?? ''} · ${batch ?? ''} × ${q}`;

  const formatVehicleOption = (num: string, type: string, cap: number | null) =>
    `${num} (${type}${cap !== null ? `, cap ${cap}` : ''})`;

  return (
    <div className="space-y-6">
      <PageHeader
        title={shipment.shipment_number}
        description={shipment.destination_address}
        actions={
          <StatusBadge
            status={
              shipment.shipment_status === 'delivered'
                ? 'healthy'
                : shipment.shipment_status === 'delivery_failed'
                  ? 'critical'
                  : 'pending'
            }
            label={t(`logistics.shipmentStatus.${shipment.shipment_status}`)}
          />
        }
      />

      {errorKey ? (
        <div
          role="alert"
          className="rounded-md border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-sm text-[var(--color-critical)]"
        >
          {t(errorKey)}
        </div>
      ) : null}

      {/* Lifecycle Stepper */}
      <div className="flex flex-wrap gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
        {SHIPMENT_LIFECYCLE_STEPS.map((step) => (
          <span
            key={step}
            className={
              step === shipment.shipment_status
                ? 'rounded-full bg-[var(--color-primary)] px-3 py-1 text-xs font-semibold text-white'
                : 'rounded-full bg-[var(--color-surface-muted)] px-3 py-1 text-xs text-[var(--color-text-muted)]'
            }
          >
            {t(`logistics.shipmentStatus.${step}`)}
          </span>
        ))}
      </div>

      {/* Role + Transition Actions */}
      {canWrite ? (
        <div className="flex flex-wrap items-end gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          {canTransitionShipment(shipment.shipment_status, 'ready') ? (
            <button
              type="button"
              disabled={readyMutation.isPending || items.length === 0}
              onClick={() => readyMutation.mutate()}
              className="rounded-md bg-[var(--color-primary)] px-3.5 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {t('logistics.markReady')}
            </button>
          ) : null}

          {canTransitionShipment(shipment.shipment_status, 'assigned') ? (
            <div className="flex flex-wrap items-end gap-2">
              <FormField id="detail-transport-mode" label={t('shipmentForm.transportType')}>
                <select
                  id="detail-transport-mode"
                  value={detailTransportMode}
                  onChange={(e) =>
                    setDetailTransportMode(e.target.value as 'internal' | 'external')
                  }
                  className="h-9 rounded-md border border-[var(--color-border)] px-2.5 text-sm"
                >
                  <option value="external">{t('shipmentForm.transportExternal')}</option>
                  <option value="internal">{t('shipmentForm.transportInternal')}</option>
                </select>
              </FormField>

              {detailTransportMode === 'internal' ? (
                eligibleVehicles.length === 0 ? (
                  <p className="text-sm text-[var(--color-warning)]">
                    {t('logistics.noEligibleVehicles')}
                  </p>
                ) : (
                  <>
                    <FormField id="assign-veh" label={t('logistics.selectVehicle')}>
                      <select
                        id="assign-veh"
                        value={selectedVehicleId || eligibleVehicles[0]?.id || ''}
                        onChange={(e) => setSelectedVehicleId(e.target.value)}
                        className="h-9 rounded-md border border-[var(--color-border)] px-2.5 text-sm"
                      >
                        {eligibleVehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {formatVehicleOption(v.vehicle_number, v.vehicle_type, v.capacity)}
                          </option>
                        ))}
                      </select>
                    </FormField>
                    <button
                      type="button"
                      disabled={assignMutation.isPending}
                      onClick={() =>
                        assignMutation.mutate(selectedVehicleId || eligibleVehicles[0]?.id || '')
                      }
                      className="h-9 rounded-md bg-[var(--color-primary)] px-3.5 text-sm font-medium text-white"
                    >
                      {t('logistics.assignVehicle')}
                    </button>
                  </>
                )
              ) : null}
            </div>
          ) : null}

          {canTransitionShipment(shipment.shipment_status, 'dispatched') ? (
            <button
              type="button"
              onClick={() => {
                dispatchOpIdRef.current = generateOperationId();
                setConfirmDispatch(true);
              }}
              className="rounded-md bg-[var(--color-primary)] px-3.5 py-2 text-sm font-medium text-white"
            >
              {t('logistics.dispatch')}
            </button>
          ) : null}

          {shipment.shipment_status === 'dispatched' ? (
            <button
              type="button"
              onClick={() => transitionMutation.mutate('mark_in_transit')}
              className="rounded-md bg-[var(--color-primary)] px-3.5 py-2 text-sm font-medium text-white"
            >
              {t('logistics.markInTransit')}
            </button>
          ) : null}

          {shipment.shipment_status === 'delivery_failed' ? (
            <button
              type="button"
              onClick={() => transitionMutation.mutate('retry_delivery')}
              className="rounded-md bg-[var(--color-primary)] px-3.5 py-2 text-sm font-medium text-white"
            >
              {t('logistics.retryDelivery')}
            </button>
          ) : null}

          {shipment.shipment_status === 'in_transit' ? (
            <>
              <button
                type="button"
                onClick={() => transitionMutation.mutate('deliver_shipment')}
                className="rounded-md bg-[var(--color-success)] px-3.5 py-2 text-sm font-medium text-white"
              >
                {t('logistics.deliver')}
              </button>
              <button
                type="button"
                onClick={() => transitionMutation.mutate('mark_delivery_failed')}
                className="rounded-md border border-[var(--color-critical-border)] px-3.5 py-2 text-sm font-medium text-[var(--color-critical)]"
              >
                {t('logistics.markDeliveryFailed')}
              </button>
            </>
          ) : null}

          {canCancelShipment(shipment.shipment_status) ? (
            <button
              type="button"
              onClick={() => setConfirmCancel(true)}
              className="rounded-md border border-[var(--color-critical-border)] px-3.5 py-2 text-sm font-medium text-[var(--color-critical)]"
            >
              {t('logistics.cancelShipment')}
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Items */}
      <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
        <h3 className="mb-3 text-sm font-semibold text-[var(--color-text)]">
          {t('logistics.items')}
        </h3>

        {canWrite && shipment.shipment_status === 'draft' ? (
          <form onSubmit={handleAddItem} className="mb-4 grid gap-3 sm:grid-cols-4">
            <FormField id="item-prod" label={t('inventory.name')} required>
              <select
                id="item-prod"
                value={productId || productsQuery.data?.rows[0]?.id || ''}
                onChange={(e) => setProductId(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
              >
                {(productsQuery.data?.rows ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField id="item-batch" label={t('inventory.batch')} required>
              <select
                id="item-batch"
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
            <FormField id="item-qty" label={t('inventory.quantity')} required>
              <input
                id="item-qty"
                type="number"
                step="any"
                required
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border)] px-2.5 text-sm"
              />
            </FormField>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={addItemMutation.isPending}
                className="h-9 rounded-md bg-[var(--color-primary)] px-3.5 text-sm font-medium text-white"
              >
                {t('logistics.addItem')}
              </button>
            </div>
          </form>
        ) : null}

        {items.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="divide-y divide-[var(--color-border)] text-sm">
            {items.map((item) => (
              <li key={item.id} className="flex items-center justify-between py-2">
                <span>
                  {formatItemLine(
                    item.product?.sku,
                    item.product?.name,
                    item.batch?.batch_number,
                    item.quantity,
                  )}
                </span>
                {canWrite && shipment.shipment_status === 'draft' ? (
                  <button
                    type="button"
                    onClick={() => removeItemMutation.mutate(item.id)}
                    className="text-xs text-[var(--color-critical)] hover:underline"
                  >
                    {t('logistics.removeItem')}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Delivery Location Sharing (Consent-Based Driver Check-in) */}
      <DeliveryLocationSharingPanel
        orgId={orgId}
        shipmentId={shipment.id}
        shipmentNumber={shipment.shipment_number}
        destinationAddress={shipment.destination_address}
        destinationLat={shipment.destination_latitude}
        destinationLng={shipment.destination_longitude}
        canManage={canWrite}
      />

      {/* History */}
      <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
        <h3 className="mb-3 text-sm font-semibold text-[var(--color-text)]">
          {t('logistics.history')}
        </h3>
        <ul className="divide-y divide-[var(--color-border)] text-sm">
          {history.map((h) => (
            <li key={h.id} className="flex justify-between py-2">
              <span>{t(`logistics.shipmentStatus.${h.to_status}`)}</span>
              <span className="text-[var(--color-text-muted)]">{h.note}</span>
            </li>
          ))}
        </ul>
      </div>

      <ConfirmDialog
        open={confirmDispatch}
        title={t('logistics.dispatchConfirmTitle')}
        description={t('logistics.dispatchConfirmDescription')}
        loading={dispatchMutation.isPending}
        onCancel={() => setConfirmDispatch(false)}
        onConfirm={() => dispatchMutation.mutate()}
      />

      <ConfirmDialog
        open={confirmCancel}
        title={t('logistics.cancelConfirmTitle')}
        description={t('logistics.cancelConfirmDescription')}
        destructive
        loading={transitionMutation.isPending}
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() => transitionMutation.mutate('cancel_shipment')}
      />
    </div>
  );
}
