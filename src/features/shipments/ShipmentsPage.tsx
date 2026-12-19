import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, MapPin, Package, Plus, Trash2, Truck, X } from 'lucide-react';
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
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import {
  type ShipmentStatus,
  validateShipmentDestination,
} from '@/lib/validation/logistics';
import { fetchBatches, fetchProducts, inventoryKeys } from '@/services/inventory.service';
import {
  addShipmentItem,
  assignVehicle,
  createShipment,
  fetchShipments,
  markShipmentReady,
  shipmentKeys,
  type ShipmentRow,
} from '@/services/shipment.service';
import { fetchVehicles, vehicleKeys } from '@/services/vehicle.service';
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

interface DraftLineItem {
  key: string;
  productId: string;
  batchId: string;
  quantity: string;
}

export function ShipmentsPage({
  embedded = false,
  externalCreateOpen,
  onExternalCreateClose,
}: {
  embedded?: boolean;
  externalCreateOpen?: boolean;
  onExternalCreateClose?: () => void;
} = {}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole, isDemoSession } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const canWrite = hasPermission(activeRole, 'logistics:write');
  const [searchParams] = useSearchParams();
  const { warehouseId: scopedWarehouseId } = useWarehouseScope();
  const { openDrawer } = useEntityDrawer();
  const { pushToast } = useToast();

  const urlStatus = searchParams.get('status') as ShipmentStatus | null;
  const initialStatus = urlStatus && ALL_STATUSES.includes(urlStatus) ? urlStatus : '';
  const prefillProductId = searchParams.get('productId') ?? '';
  const prefillDest = searchParams.get('dest') ?? '';
  const prefillCarrier = searchParams.get('carrier') ?? '';
  const prefillQty = searchParams.get('qty') ?? '1';

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<ShipmentStatus | ''>(initialStatus);
  const warehouseFilter = scopedWarehouseId ?? '';
  const [localShowCreate, setLocalShowCreate] = useState(
    () =>
      searchParams.get('action') === 'new' ||
      Boolean(prefillProductId) ||
      Boolean(searchParams.get('fromToken')),
  );
  const showCreate = externalCreateOpen ?? localShowCreate;
  const setShowCreate = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(showCreate) : next;
    setLocalShowCreate(resolved);
    if (!resolved && onExternalCreateClose) {
      onExternalCreateClose();
    }
  };
  const [warehouseId, setWarehouseId] = useState(scopedWarehouseId ?? '');
  const [destination, setDestination] = useState(prefillDest);
  const [destLat, setDestLat] = useState('');
  const [destLng, setDestLng] = useState('');
  const [shipperName, setShipperName] = useState(prefillCarrier);
  const [transportType, setTransportType] = useState<'internal' | 'external'>('external');
  const [trackingRef, setTrackingRef] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [expectedEndDate, setExpectedEndDate] = useState('');
  const [markReadyOnCreate, setMarkReadyOnCreate] = useState(true);
  const [lineItems, setLineItems] = useState<DraftLineItem[]>(() => [
    { key: 'line-1', productId: prefillProductId, batchId: '', quantity: prefillQty },
  ]);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const warehousesQuery = useQuery({
    queryKey: warehouseKeys.list(orgId, 1, ''),
    queryFn: () => fetchWarehouses(orgId, 1, 50),
    enabled: Boolean(orgId),
  });

  const productsQuery = useQuery({
    queryKey: inventoryKeys.products(orgId, 1, ''),
    queryFn: () => fetchProducts(orgId, 1, 100),
    enabled: Boolean(orgId && showCreate),
  });

  const batchesQuery = useQuery({
    queryKey: inventoryKeys.batches(orgId),
    queryFn: () => fetchBatches(orgId),
    enabled: Boolean(orgId && showCreate),
  });

  const vehiclesQuery = useQuery({
    queryKey: vehicleKeys.list(orgId, 1, ''),
    queryFn: () => fetchVehicles(orgId, 1, 50),
    enabled: Boolean(orgId && showCreate),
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
    mutationFn: async () => {
      const targetWh = warehouseId || warehousesQuery.data?.rows[0]?.id || '';
      const metaParts: string[] = [];
      if (shipperName.trim()) {
        metaParts.push(`${t('shipmentForm.shipperName')}: ${shipperName.trim()}`);
      }
      if (expectedEndDate) {
        metaParts.push(`${t('shipmentForm.expectedEndDate')}: ${expectedEndDate.replace('T', ' ')}`);
      }
      const fullDestination =
        metaParts.length > 0
          ? `${destination.trim()} (${metaParts.join(' | ')})`
          : destination.trim();

      const latVal = destLat.trim() ? Number(destLat) : null;
      const lngVal = destLng.trim() ? Number(destLng) : null;

      const created = await createShipment({
        warehouseId: targetWh,
        destinationAddress: fullDestination,
        destLat: latVal !== null && !Number.isNaN(latVal) ? latVal : null,
        destLng: lngVal !== null && !Number.isNaN(lngVal) ? lngVal : null,
        scheduledDispatch: startDate ? new Date(startDate).toISOString() : null,
      });

      const validItems = lineItems.filter(
        (li) => li.productId && li.batchId && Number(li.quantity) > 0,
      );
      for (const item of validItems) {
        await addShipmentItem({
          shipmentId: created.id,
          productId: item.productId,
          batchId: item.batchId,
          quantity: Number(item.quantity),
        });
      }

      if (vehicleId) {
        await assignVehicle(created.id, vehicleId);
      }

      if (markReadyOnCreate && validItems.length > 0) {
        await markShipmentReady(created.id);
      }

      return created;
    },
    onSuccess: (created) => {
      setShowCreate(false);
      setDestination('');
      setDestLat('');
      setDestLng('');
      setShipperName('');
      setVehicleId('');
      setExpectedEndDate('');
      setLineItems([{ key: 'line-1', productId: '', batchId: '', quantity: '1' }]);
      setErrorKey(null);
      void queryClient.invalidateQueries({ queryKey: shipmentKeys.all });
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
      void queryClient.invalidateQueries({ queryKey: vehicleKeys.all });
      pushToast({ title: created.shipment_number, variant: 'success' });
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
    if (startDate && expectedEndDate && new Date(expectedEndDate) < new Date(startDate)) {
      setErrorKey('shipmentForm.invalidDates');
      return;
    }
    const hasPartialItem = lineItems.some(
      (li) =>
        (li.productId || li.batchId) &&
        (!li.productId || !li.batchId || Number(li.quantity) <= 0 || Number.isNaN(Number(li.quantity))),
    );
    if (hasPartialItem) {
      setErrorKey('shipmentForm.invalidItems');
      return;
    }
    setErrorKey(null);
    createMutation.mutate();
  };

  const addLineItem = () => {
    setLineItems((prev) => [
      ...prev,
      { key: `line-${Date.now()}`, productId: '', batchId: '', quantity: '1' },
    ]);
  };

  const updateLineItem = (key: string, patch: Partial<DraftLineItem>) => {
    setLineItems((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const removeLineItem = (key: string) => {
    setLineItems((prev) => (prev.length > 1 ? prev.filter((item) => item.key !== key) : prev));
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

  const allBatches = batchesQuery.data ?? [];
  const availableVehicles = (vehiclesQuery.data?.rows ?? []).filter(
    (v) => v.operational_status === 'available',
  );
  const formatVehicleOption = (num: string, type: string) => `${num} (${type})`;
  const formatProductOption = (sku: string, name: string) => `${sku} - ${name}`;

  const rows = shipmentsQuery.data?.rows ?? [];
  const readyCount = rows.filter((r) => r.shipment_status === 'ready' || r.shipment_status === 'assigned').length;
  const transitCount = rows.filter((r) => r.shipment_status === 'dispatched' || r.shipment_status === 'in_transit').length;
  const deliveredCount = rows.filter((r) => r.shipment_status === 'delivered').length;

  return (
    <div className="space-y-4">
      {!embedded ? (
        <PageHeader
          title={t('logistics.shipmentsTitle')}
          description={t('logistics.shipmentsDescription')}
          actions={
            canWrite ? (
              <Button onClick={() => setShowCreate((v) => !v)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('logistics.createShipment')}
              </Button>
            ) : null
          }
        />
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="p-3.5">
            <div className="text-xs font-medium text-[var(--color-text-muted)]">
              {t('logistics.allStatuses')}
            </div>
            <div className="mt-1 text-2xl font-bold text-[var(--color-text)]">
              {shipmentsQuery.data?.total ?? 0}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <div className="text-xs font-medium text-[var(--color-text-muted)]">
              {t('pipeline.reserved')}
            </div>
            <div className="mt-1 text-2xl font-bold text-[var(--color-warning)]">{readyCount}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <div className="text-xs font-medium text-[var(--color-text-muted)]">
              {t('pipeline.inTransit')}
            </div>
            <div className="mt-1 text-2xl font-bold text-[var(--color-primary)]">
              {transitCount}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <div className="text-xs font-medium text-[var(--color-text-muted)]">
              {t('pipeline.delivered')}
            </div>
            <div className="mt-1 text-2xl font-bold text-[var(--color-success)]">
              {deliveredCount}
            </div>
          </CardContent>
        </Card>
      </div>

      {showCreate ? (
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-xl border border-[var(--color-primary)]/30 bg-[var(--color-surface)] p-5 shadow-[var(--shadow-md)]"
        >
          <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[var(--color-text)]">
                {t('logistics.createShipment')}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              {isDemoSession ? (
                <button
                  type="button"
                  onClick={() => {
                    const wh = warehousesQuery.data?.rows[0]?.id ?? '';
                    const veh = vehiclesQuery.data?.rows.find((v) => v.operational_status === 'available')?.id ?? '';
                    const prod = productsQuery.data?.rows[0]?.id ?? '';
                    const batch = batchesQuery.data?.find((b) => b.product_id === prod)?.id ?? batchesQuery.data?.[0]?.id ?? '';
                    if (wh) setWarehouseId(wh);
                    setDestination('Jaipur Retail Distribution Center, RJ');
                    setDestLat('26.9124');
                    setDestLng('75.7873');
                    setShipperName('Bharat Freight Express');
                    if (veh) setVehicleId(veh);
                    const start = new Date();
                    const end = new Date(Date.now() + 2 * 24 * 60 * 60_000);
                    setStartDate(start.toISOString().slice(0, 16));
                    setExpectedEndDate(end.toISOString().slice(0, 16));
                    setMarkReadyOnCreate(true);
                    if (prod) {
                      setLineItems([{ key: 'line-demo-1', productId: prod, batchId: batch, quantity: '20' }]);
                    }
                  }}
                  className="cursor-pointer rounded-md border border-[var(--color-primary)]/40 bg-[var(--color-primary-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--color-primary)]"
                >
                  {t('demoTools.prefill')}
                </button>
              ) : null}
              <button
                type="button"
                aria-label={t('actions.close')}
                onClick={() => setShowCreate(false)}
                className="cursor-pointer rounded-md p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          {errorKey ? (
            <div role="alert" className="text-sm font-medium text-[var(--color-critical)]">
              {t(errorKey)}
            </div>
          ) : null}

          <div className="space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-subtle)]">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('shipmentForm.routeSection')}</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormField id="shp-wh" label={t('inventory.warehouse')} required>
                <select
                  id="shp-wh"
                  value={warehouseId || warehousesQuery.data?.rows[0]?.id || ''}
                  onChange={(e) => setWarehouseId(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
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
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="shp-lat" label={t('shipmentForm.destLat')}>
                <input
                  id="shp-lat"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={destLat}
                  onChange={(e) => setDestLat(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="shp-lng" label={t('shipmentForm.destLng')}>
                <input
                  id="shp-lng"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  value={destLng}
                  onChange={(e) => setDestLng(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
            </div>
          </div>

          <div className="space-y-3 border-t border-[var(--color-border)] pt-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-subtle)]">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('shipmentForm.scheduleSection')}</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormField id="shp-transport-type" label={t('shipmentForm.transportType')}>
                <select
                  id="shp-transport-type"
                  value={transportType}
                  onChange={(e) => {
                    const next = e.target.value as 'internal' | 'external';
                    setTransportType(next);
                    if (next === 'external') {
                      setVehicleId('');
                    }
                  }}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                >
                  <option value="external">{t('shipmentForm.transportExternal')}</option>
                  <option value="internal">{t('shipmentForm.transportInternal')}</option>
                </select>
              </FormField>

              {transportType === 'internal' ? (
                <FormField id="shp-vehicle" label={t('shipmentForm.assignVehicle')}>
                  <select
                    id="shp-vehicle"
                    value={vehicleId}
                    onChange={(e) => setVehicleId(e.target.value)}
                    className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                  >
                    <option value="">{t('shipmentForm.noVehicleOption')}</option>
                    {availableVehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {formatVehicleOption(v.vehicle_number, v.vehicle_type)}
                      </option>
                    ))}
                  </select>
                </FormField>
              ) : (
                <>
                  <FormField id="shp-shipper" label={t('shipmentForm.shipperName')}>
                    <input
                      id="shp-shipper"
                      value={shipperName}
                      onChange={(e) => setShipperName(e.target.value)}
                      placeholder={t('shipmentForm.shipperPlaceholder')}
                      className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                    />
                  </FormField>
                  <FormField id="shp-tracking-ref" label={t('shipmentForm.trackingRef')}>
                    <input
                      id="shp-tracking-ref"
                      value={trackingRef}
                      onChange={(e) => setTrackingRef(e.target.value)}
                      className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                    />
                  </FormField>
                </>
              )}
              <FormField id="shp-start" label={t('shipmentForm.startDate')}>
                <input
                  id="shp-start"
                  type="datetime-local"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="shp-end" label={t('shipmentForm.expectedEndDate')}>
                <input
                  id="shp-end"
                  type="datetime-local"
                  value={expectedEndDate}
                  onChange={(e) => setExpectedEndDate(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
            </div>
          </div>

          <div className="space-y-3 border-t border-[var(--color-border)] pt-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-subtle)]">
                <Package className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('shipmentForm.itemsSection')}</span>
              </div>
              <Button type="button" size="sm" variant="secondary" onClick={addLineItem}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {t('shipmentForm.addItem')}
              </Button>
            </div>

            <div className="space-y-2">
              {lineItems.map((item) => {
                const productBatches = allBatches.filter(
                  (b) => !item.productId || b.product_id === item.productId,
                );
                return (
                  <div
                    key={item.key}
                    className="grid gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)]/50 p-2.5 sm:grid-cols-12"
                  >
                    <select
                      aria-label={t('shipmentForm.selectProduct')}
                      value={item.productId}
                      onChange={(e) =>
                        updateLineItem(item.key, { productId: e.target.value, batchId: '' })
                      }
                      className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm sm:col-span-5"
                    >
                      <option value="">{t('shipmentForm.selectProduct')}</option>
                      {(productsQuery.data?.rows ?? []).map((p) => (
                        <option key={p.id} value={p.id}>
                          {formatProductOption(p.sku, p.name)}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={t('shipmentForm.selectBatch')}
                      value={item.batchId}
                      onChange={(e) => updateLineItem(item.key, { batchId: e.target.value })}
                      className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm sm:col-span-4"
                    >
                      <option value="">{t('shipmentForm.selectBatch')}</option>
                      {productBatches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.expiry_date ? `${b.batch_number} (${b.expiry_date})` : b.batch_number}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      inputMode="numeric"
                      aria-label={t('shipmentForm.qtyPlaceholder')}
                      placeholder={t('shipmentForm.qtyPlaceholder')}
                      value={item.quantity}
                      onChange={(e) => updateLineItem(item.key, { quantity: e.target.value })}
                      className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm sm:col-span-2"
                    />
                    <button
                      type="button"
                      aria-label={t('shipmentForm.removeItem')}
                      onClick={() => removeLineItem(item.key)}
                      disabled={lineItems.length === 1}
                      className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-[var(--color-border)] text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] disabled:opacity-40 sm:col-span-1"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[var(--color-text)]">
              <input
                type="checkbox"
                checked={markReadyOnCreate}
                onChange={(e) => setMarkReadyOnCreate(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--color-border-strong)]"
              />
              <span>{t('shipmentForm.markReady')}</span>
            </label>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={() => setShowCreate(false)}>
                {t('actions.cancel')}
              </Button>
              <Button type="submit" isLoading={createMutation.isPending}>
                {t('actions.create')}
              </Button>
            </div>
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
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setStatusFilter('');
                setPage(1);
              }}
              className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                statusFilter === ''
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              {t('logistics.allStatuses')}
            </button>
            {ALL_STATUSES.filter((s) => s !== 'cancelled').map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setStatusFilter(s);
                  setPage(1);
                }}
                className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  statusFilter === s
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                {t(`logistics.shipmentStatus.${s}`)}
              </button>
            ))}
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
