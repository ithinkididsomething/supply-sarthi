import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, MapPin, Package, Printer, Truck } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { EntityDrawer, useEntityDrawer } from '@/components/drawer/EntityDrawer';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { ErrorState, LoadingState } from '@/components/feedback/StateViews';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { BaseMap } from '@/components/maps/BaseMap';
import { VehicleMarker } from '@/components/maps/MapLayers';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { hasPermission } from '@/lib/permissions';
import { classifyFreshness } from '@/lib/tracking/freshness';
import {
  fetchBatches,
  fetchProductById,
  fetchStockMovementsPage,
  inventoryKeys,
} from '@/services/inventory.service';
import {
  dispatchShipment,
  fetchProductShipments,
  fetchShipmentDetail,
  markShipmentReady,
  shipmentKeys,
  transitionShipment,
} from '@/services/shipment.service';
import { fetchCurrentLocations, trackingKeys } from '@/services/tracking.service';
import { fetchVehicles, vehicleKeys } from '@/services/vehicle.service';
import { fetchLocationOccupancy, fetchLocations, warehouseKeys } from '@/services/warehouse.service';

export function EntityDrawersHost() {
  const { drawer, closeDrawer } = useEntityDrawer();
  if (!drawer) return null;

  if (drawer.type === 'product') {
    return <ProductEntityDrawer productId={drawer.id} onClose={closeDrawer} />;
  }
  if (drawer.type === 'shipment') {
    return <ShipmentEntityDrawer shipmentId={drawer.id} onClose={closeDrawer} />;
  }
  if (drawer.type === 'location') {
    return <LocationEntityDrawer locationId={drawer.id} onClose={closeDrawer} />;
  }
  if (drawer.type === 'vehicle') {
    return <VehicleEntityDrawer vehicleId={drawer.id} onClose={closeDrawer} />;
  }
  return null;
}

function ProductEntityDrawer({
  productId,
  onClose,
}: {
  productId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { activeOrg, activeRole } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const canWrite = hasPermission(activeRole, 'inventory:write');
  const canShip = hasPermission(activeRole, 'logistics:write');
  const { openDrawer } = useEntityDrawer();
  const [searchParams, setSearchParams] = useSearchParams();
  const dtab = searchParams.get('dtab') ?? 'overview';

  const setDtab = (tab: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('dtab', tab);
      return next;
    });
  };

  const productQuery = useQuery({
    queryKey: inventoryKeys.productDetail(productId),
    queryFn: () => fetchProductById(productId),
  });

  const batchesQuery = useQuery({
    queryKey: inventoryKeys.batches(orgId, productId),
    queryFn: () => fetchBatches(orgId, productId),
    enabled: Boolean(orgId),
  });

  const shipmentsQuery = useQuery({
    queryKey: shipmentKeys.byProduct(productId),
    queryFn: () => fetchProductShipments(productId),
  });

  const movementsQuery = useQuery({
    queryKey: inventoryKeys.movements(orgId, 1, productId, null),
    queryFn: () =>
      fetchStockMovementsPage({
        orgId,
        productId,
        movementType: null,
        page: 1,
        pageSize: 15,
      }),
    enabled: Boolean(orgId),
  });

  const product = productQuery.data;

  return (
    <EntityDrawer
      open
      onClose={onClose}
      title={product ? product.name : t('nav.productDetails')}
      subtitle={product ? `${product.sku} · ${product.unit_of_measurement}` : undefined}
      badge={
        product ? (
          <StatusBadge
            status={product.is_active ? 'healthy' : 'inactive'}
            label={product.is_active ? t('products.active') : t('products.inactive')}
          />
        ) : undefined
      }
      headerActions={
        product ? (
          <>
            {canShip ? (
              <Button
                size="sm"
                onClick={() =>
                  navigate(`/shipments?tab=shipments&action=new&productId=${product.id}`)
                }
              >
                <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                {t('drawer.shipThis')}
              </Button>
            ) : null}
            {canWrite ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => navigate(`/stock?tab=items&action=receive&productId=${product.id}`)}
              >
                {t('drawer.receiveHere')}
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              {t('drawer.printLabel')}
            </Button>
          </>
        ) : undefined
      }
      tabs={[
        { id: 'overview', label: t('drawer.overview') },
        { id: 'stock', label: t('drawer.stock') },
        { id: 'shipments', label: t('drawer.shipments') },
        { id: 'movements', label: t('drawer.movements') },
        { id: 'expiry', label: t('drawer.expiryBarcodes') },
      ]}
      activeTab={dtab}
      onTabChange={setDtab}
    >
      {productQuery.isLoading ? (
        <LoadingState />
      ) : productQuery.isError || !product ? (
        <ErrorState message={t('errors.generic')} onRetry={() => void productQuery.refetch()} />
      ) : dtab === 'overview' ? (
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg border border-[var(--color-border)] p-3">
            <dt className="text-xs text-[var(--color-text-muted)]">{t('products.sku')}</dt>
            <dd className="mt-1 font-mono font-medium">{product.sku}</dd>
          </div>
          <div className="rounded-lg border border-[var(--color-border)] p-3">
            <dt className="text-xs text-[var(--color-text-muted)]">{t('products.category')}</dt>
            <dd className="mt-1 font-medium">{product.category ?? '-'}</dd>
          </div>
          <div className="rounded-lg border border-[var(--color-border)] p-3">
            <dt className="text-xs text-[var(--color-text-muted)]">{t('products.reorderLevel')}</dt>
            <dd className="mt-1 font-medium">{product.reorder_level ?? 0}</dd>
          </div>
          <div className="rounded-lg border border-[var(--color-border)] p-3">
            <dt className="text-xs text-[var(--color-text-muted)]">{t('products.barcode')}</dt>
            <dd className="mt-1 font-mono">{product.barcode ?? '-'}</dd>
          </div>
        </dl>
      ) : dtab === 'stock' ? (
        <div className="space-y-2">
          {(batchesQuery.data ?? []).length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">{t('drawer.noContents')}</p>
          ) : (
            (batchesQuery.data ?? []).map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-lg border border-[var(--color-border)] p-3 text-sm"
              >
                <div>
                  <div className="font-mono font-medium">{b.batch_number}</div>
                  <div className="text-xs text-[var(--color-text-muted)]">
                    {b.expiry_date ?? '-'}
                  </div>
                </div>
                <Badge variant="neutral">{b.manufacturing_date ?? t('status.healthy')}</Badge>
              </div>
            ))
          )}
        </div>
      ) : dtab === 'shipments' ? (
        <div className="space-y-2">
          {(shipmentsQuery.data ?? []).length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">{t('drawer.noLinkedShipments')}</p>
          ) : (
            (shipmentsQuery.data ?? []).map((link) =>
              link.shipment ? (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => openDrawer('shipment', link.shipment!.id)}
                  className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-[var(--color-border)] p-3 text-left text-sm hover:bg-[var(--color-surface-muted)]"
                >
                  <div>
                    <div className="font-semibold text-[var(--color-primary)]">
                      {link.shipment.shipment_number}
                    </div>
                    <div className="text-xs text-[var(--color-text-muted)]">
                      {link.shipment.destination_address}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{link.quantity}</span>
                    <StatusBadge
                      status={
                        link.shipment.shipment_status === 'delivered'
                          ? 'healthy'
                          : link.shipment.shipment_status === 'delivery_failed'
                            ? 'critical'
                            : 'pending'
                      }
                      label={t(`shipments.status.${link.shipment.shipment_status}`)}
                    />
                  </div>
                </button>
              ) : null,
            )
          )}
        </div>
      ) : dtab === 'movements' ? (
        <div className="space-y-2">
          {(movementsQuery.data?.rows ?? []).map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between rounded-lg border border-[var(--color-border)] p-3 text-sm"
            >
              <div>
                <div className="font-medium">{m.movement_type}</div>
                <div className="text-xs text-[var(--color-text-muted)]">{m.created_at}</div>
              </div>
              <span className="font-mono font-semibold">{m.quantity}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2 text-sm">
          <div className="rounded-lg border border-[var(--color-border)] p-3">
            <div className="text-xs text-[var(--color-text-muted)]">{t('products.barcode')}</div>
            <div className="mt-1 font-mono font-medium">{product.barcode ?? '-'}</div>
          </div>
          {(batchesQuery.data ?? []).map((b) => (
            <div
              key={b.id}
              className="flex items-center justify-between rounded-lg border border-[var(--color-border)] p-3"
            >
              <span className="font-mono">{b.batch_number}</span>
              <span className="text-xs text-[var(--color-text-muted)]">{b.expiry_date ?? '-'}</span>
            </div>
          ))}
        </div>
      )}
    </EntityDrawer>
  );
}

function ShipmentEntityDrawer({
  shipmentId,
  onClose,
}: {
  shipmentId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const canWrite = hasPermission(activeRole, 'logistics:write');
  const { openDrawer } = useEntityDrawer();
  const [searchParams, setSearchParams] = useSearchParams();
  const [dispatchConfirmOpen, setDispatchConfirmOpen] = useState(false);
  const dispatchOpIdRef = useRef<string>('');
  const dtab = searchParams.get('dtab') ?? 'overview';

  const setDtab = (tab: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('dtab', tab);
      return next;
    });
  };

  const detailQuery = useQuery({
    queryKey: shipmentKeys.detail(shipmentId),
    queryFn: () => fetchShipmentDetail(shipmentId),
  });

  const locationsQuery = useQuery({
    queryKey: trackingKeys.current(orgId),
    queryFn: () => fetchCurrentLocations(orgId),
    enabled: Boolean(orgId),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: shipmentKeys.all });
    await queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
  };

  const readyMut = useMutation({
    mutationFn: () => markShipmentReady(shipmentId),
    onSuccess: invalidate,
  });
  const dispatchMut = useMutation({
    mutationFn: () => {
      if (!dispatchOpIdRef.current) {
        dispatchOpIdRef.current = crypto.randomUUID();
      }
      return dispatchShipment(shipmentId, dispatchOpIdRef.current);
    },
    onSuccess: async () => {
      dispatchOpIdRef.current = '';
      setDispatchConfirmOpen(false);
      await invalidate();
    },
  });
  const deliverMut = useMutation({
    mutationFn: () => transitionShipment('deliver_shipment', shipmentId),
    onSuccess: invalidate,
  });
  const failMut = useMutation({
    mutationFn: () =>
      transitionShipment('mark_delivery_failed', shipmentId, t('shipments.status.delivery_failed')),
    onSuccess: invalidate,
  });
  const cancelMut = useMutation({
    mutationFn: () =>
      transitionShipment('cancel_shipment', shipmentId, t('shipments.status.cancelled')),
    onSuccess: invalidate,
  });

  const shipment = detailQuery.data?.shipment;
  const items = detailQuery.data?.items ?? [];
  const history = detailQuery.data?.history ?? [];
  const vehicleLoc = (locationsQuery.data ?? []).find(
    (v) => v.vehicle_id && v.vehicle_id === shipment?.vehicle_id,
  );

  return (
    <>
      <EntityDrawer
        open
        onClose={onClose}
        title={shipment ? shipment.shipment_number : t('nav.shipments')}
        subtitle={shipment?.destination_address}
        badge={
          shipment ? (
            <StatusBadge
              status={
                shipment.shipment_status === 'delivered'
                  ? 'healthy'
                  : shipment.shipment_status === 'delivery_failed'
                    ? 'critical'
                    : 'pending'
              }
              label={t(`shipments.status.${shipment.shipment_status}`)}
            />
          ) : undefined
        }
        headerActions={
          shipment ? (
            <>
              {canWrite && shipment.shipment_status === 'draft' ? (
                <Button size="sm" onClick={() => readyMut.mutate()} isLoading={readyMut.isPending}>
                  {t('shipments.markReady')}
                </Button>
              ) : null}
              {canWrite &&
              (shipment.shipment_status === 'ready' || shipment.shipment_status === 'assigned') ? (
                <Button
                  size="sm"
                  onClick={() => {
                    dispatchOpIdRef.current = crypto.randomUUID();
                    setDispatchConfirmOpen(true);
                  }}
                >
                  {t('shipments.dispatch')}
                </Button>
              ) : null}
              {canWrite &&
              (shipment.shipment_status === 'dispatched' ||
                shipment.shipment_status === 'in_transit') ? (
                <>
                  <Button
                    size="sm"
                    onClick={() => deliverMut.mutate()}
                    isLoading={deliverMut.isPending}
                  >
                    {t('shipments.deliver')}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => failMut.mutate()}
                    isLoading={failMut.isPending}
                  >
                    {t('shipments.fail')}
                  </Button>
                </>
              ) : null}
              {canWrite &&
              ['draft', 'ready', 'assigned'].includes(shipment.shipment_status) ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => cancelMut.mutate()}
                  isLoading={cancelMut.isPending}
                >
                  {t('actions.cancel')}
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="secondary"
                onClick={() => navigate(`/logistics/shipments/${shipment.id}`)}
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                {t('drawer.openFullPage')}
              </Button>
            </>
          ) : undefined
        }
        tabs={[
          { id: 'overview', label: t('drawer.overview') },
          { id: 'items', label: t('drawer.itemsImpact') },
          { id: 'tracking', label: t('drawer.tracking') },
          { id: 'history', label: t('drawer.history') },
        ]}
        activeTab={dtab}
        onTabChange={setDtab}
      >
        {detailQuery.isLoading ? (
          <LoadingState />
        ) : detailQuery.isError || !shipment ? (
          <ErrorState message={t('errors.generic')} onRetry={() => void detailQuery.refetch()} />
        ) : dtab === 'overview' ? (
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div className="rounded-lg border border-[var(--color-border)] p-3">
              <dt className="text-xs text-[var(--color-text-muted)]">{t('shipments.destination')}</dt>
              <dd className="mt-1 font-medium">{shipment.destination_address}</dd>
            </div>
            <div className="rounded-lg border border-[var(--color-border)] p-3">
              <dt className="text-xs text-[var(--color-text-muted)]">
                {t('shipments.scheduledDispatch')}
              </dt>
              <dd className="mt-1 font-medium">{shipment.scheduled_dispatch ?? '-'}</dd>
            </div>
            <div className="rounded-lg border border-[var(--color-border)] p-3">
              <dt className="text-xs text-[var(--color-text-muted)]">{t('shipments.actualDispatch')}</dt>
              <dd className="mt-1 font-medium">{shipment.actual_dispatch ?? '-'}</dd>
            </div>
            <div className="rounded-lg border border-[var(--color-border)] p-3">
              <dt className="text-xs text-[var(--color-text-muted)]">{t('shipments.deliveredAt')}</dt>
              <dd className="mt-1 font-medium">{shipment.delivered_at ?? '-'}</dd>
            </div>
          </dl>
        ) : dtab === 'items' ? (
          <div className="space-y-3">
            <p className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3 text-xs text-[var(--color-text-muted)]">
              {t('drawer.stockImpactSummary')}
            </p>
            {items.map((item) => {
              const itemMeta = `${item.product?.sku ?? ''} - ${item.batch?.batch_number ?? item.batch_id}`;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openDrawer('product', item.product_id)}
                  className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-[var(--color-border)] p-3 text-left text-sm hover:bg-[var(--color-surface-muted)]"
                >
                  <div>
                    <div className="font-medium text-[var(--color-primary)]">
                      {item.product?.name ?? item.product_id}
                    </div>
                    <div className="text-xs text-[var(--color-text-muted)]">{itemMeta}</div>
                  </div>
                  <Badge variant="warning">{item.quantity}</Badge>
                </button>
              );
            })}
          </div>
        ) : dtab === 'tracking' ? (
          <div className="space-y-3">
            {vehicleLoc ? (
              <>
                <div className="flex items-center justify-between">
                  <Badge variant="warning">{t('tracking.simulated')}</Badge>
                  <StatusBadge
                    status={classifyFreshness(vehicleLoc.recorded_at) === 'live' ? 'healthy' : 'pending'}
                    label={t(`tracking.${classifyFreshness(vehicleLoc.recorded_at)}`)}
                  />
                </div>
                <div className="h-64 overflow-hidden rounded-lg border border-[var(--color-border)]">
                  <BaseMap center={[vehicleLoc.latitude, vehicleLoc.longitude]} zoom={10}>
                    <VehicleMarker
                      latitude={vehicleLoc.latitude}
                      longitude={vehicleLoc.longitude}
                      label={shipment.shipment_number}
                      status={classifyFreshness(vehicleLoc.recorded_at)}
                    />
                  </BaseMap>
                </div>
              </>
            ) : (
              <p className="text-sm text-[var(--color-text-muted)]">{t('tracking.noVehicle')}</p>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {history.map((h) => (
              <div
                key={h.id}
                className="rounded-lg border border-[var(--color-border)] p-3 text-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium">{t(`shipments.status.${h.to_status}`)}</span>
                  <span className="text-xs text-[var(--color-text-muted)]">{h.created_at}</span>
                </div>
                {h.note ? (
                  <p className="mt-1 text-xs text-[var(--color-text-muted)]">{h.note}</p>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </EntityDrawer>

      <ConfirmDialog
        open={dispatchConfirmOpen}
        title={t('shipments.dispatch')}
        description={t('drawer.stockImpactSummary')}
        confirmLabel={t('shipments.dispatch')}
        cancelLabel={t('actions.cancel')}
        onCancel={() => setDispatchConfirmOpen(false)}
        onConfirm={() => dispatchMut.mutate()}
      />
    </>
  );
}

function LocationEntityDrawer({
  locationId,
  onClose,
}: {
  locationId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id ?? '';

  const locationsQuery = useQuery({
    queryKey: warehouseKeys.locations(orgId),
    queryFn: () => fetchLocations(orgId),
    enabled: Boolean(orgId),
  });

  const occupancyQuery = useQuery({
    queryKey: warehouseKeys.occupancy(orgId),
    queryFn: () => fetchLocationOccupancy(orgId),
    enabled: Boolean(orgId),
  });

  const location = (locationsQuery.data ?? []).find((l) => l.id === locationId);
  const occupancy = (occupancyQuery.data ?? []).find((o) => o.location_id === locationId);
  const capacityLabel = `${t('locations.capacity')}: ${occupancy?.total_on_hand ?? 0} / ${location?.capacity ?? '-'}`;

  return (
    <EntityDrawer
      open
      onClose={onClose}
      title={location ? location.location_name : t('nav.storageLocations')}
      subtitle={location?.location_code}
      headerActions={
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => navigate(`/stock?tab=items&action=transfer&locationId=${locationId}`)}
          >
            {t('drawer.transferHere')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            {t('drawer.printLabel')}
          </Button>
        </div>
      }
    >
      {locationsQuery.isLoading ? (
        <LoadingState />
      ) : !location ? (
        <ErrorState message={t('errors.generic')} />
      ) : (
        <div className="space-y-3 text-sm">
          <div className="rounded-lg border border-[var(--color-border)] p-3">
            <div className="flex items-center gap-2 font-medium">
              <MapPin className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{location.location_type}</span>
            </div>
            <div className="mt-2 text-xs text-[var(--color-text-muted)]">{capacityLabel}</div>
          </div>
          <div className="rounded-lg border border-[var(--color-border)] p-3">
            <div className="flex items-center gap-2 font-medium">
              <Package className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{t('drawer.contents')}</span>
            </div>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              {occupancy?.total_on_hand ? `${occupancy.total_on_hand}` : t('drawer.noContents')}
            </p>
          </div>
        </div>
      )}
    </EntityDrawer>
  );
}

function VehicleEntityDrawer({
  vehicleId,
  onClose,
}: {
  vehicleId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id ?? '';

  const vehiclesQuery = useQuery({
    queryKey: vehicleKeys.list(orgId, 1, ''),
    queryFn: () => fetchVehicles(orgId, 1, 50),
    enabled: Boolean(orgId),
  });

  const locationsQuery = useQuery({
    queryKey: trackingKeys.current(orgId),
    queryFn: () => fetchCurrentLocations(orgId),
    enabled: Boolean(orgId),
  });

  const vehicle = (vehiclesQuery.data?.rows ?? []).find((v) => v.id === vehicleId);
  const currentLoc = (locationsQuery.data ?? []).find((l) => l.vehicle_id === vehicleId);

  return (
    <EntityDrawer
      open
      onClose={onClose}
      title={vehicle ? vehicle.vehicle_number : t('nav.vehicles')}
      subtitle={vehicle?.vehicle_type}
      badge={
        vehicle ? (
          <StatusBadge
            status={
              vehicle.operational_status === 'available' || vehicle.operational_status === 'in_transit'
                ? 'healthy'
                : 'inactive'
            }
            label={vehicle.operational_status}
          />
        ) : undefined
      }
    >
      {vehiclesQuery.isLoading ? (
        <LoadingState />
      ) : !vehicle ? (
        <ErrorState message={t('errors.generic')} />
      ) : (
        <div className="space-y-3 text-sm">
          <div className="rounded-lg border border-[var(--color-border)] p-3">
            <div className="text-xs text-[var(--color-text-muted)]">{t('vehicles.capacity')}</div>
            <div className="mt-1 font-medium">{vehicle.capacity ?? '-'}</div>
          </div>
          {currentLoc ? (
            <div className="h-56 overflow-hidden rounded-lg border border-[var(--color-border)]">
              <BaseMap center={[currentLoc.latitude, currentLoc.longitude]} zoom={10}>
                <VehicleMarker
                  latitude={currentLoc.latitude}
                  longitude={currentLoc.longitude}
                  label={vehicle.vehicle_number}
                  status={classifyFreshness(currentLoc.recorded_at)}
                />
              </BaseMap>
            </div>
          ) : null}
        </div>
      )}
    </EntityDrawer>
  );
}
