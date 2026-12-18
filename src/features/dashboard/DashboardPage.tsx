import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  Boxes,
  Navigation,
  Package,
  PackageCheck,
  Truck,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '@/app/AuthProvider';
import { useWarehouseScope } from '@/app/WarehouseScopeProvider';
import { useEntityDrawer } from '@/components/drawer/EntityDrawer';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/StateViews';
import { BaseMap } from '@/components/maps/BaseMap';
import { VehicleMarker } from '@/components/maps/MapLayers';
import { PageHeader } from '@/components/navigation/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { KpiCard } from '@/components/ui/KpiCard';
import { SkeletonCard } from '@/components/ui/Skeleton';
import {
  AdminTechnicalOverview,
  InventoryStaffWorkspace,
  LogisticsStaffWorkspace,
  ManagerSignalsPanel,
} from '@/features/dashboard/RoleDashboards';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import { classifyFreshness } from '@/lib/tracking/freshness';
import { formatNumber } from '@/lib/utils/formatters';
import {
  analyticsKeys,
  fetchDashboardKpis,
  fetchLowStock,
  fetchMovementTrend,
  fetchShipmentStatusCounts,
  fetchStockByWarehouse,
} from '@/services/analytics.service';
import { fetchShipments, shipmentKeys } from '@/services/shipment.service';
import { fetchCurrentLocations, trackingKeys } from '@/services/tracking.service';

export function DashboardPage() {
  const { t, i18n } = useTranslation();
  const { activeOrg, activeRole } = useAuth();
  const { warehouseId } = useWarehouseScope();
  const { openDrawer } = useEntityDrawer();
  const orgId = activeOrg?.id ?? '';

  const kpisQuery = useQuery({
    queryKey: analyticsKeys.kpis(orgId, warehouseId),
    queryFn: () => fetchDashboardKpis(orgId, warehouseId),
    enabled: Boolean(orgId),
  });

  const readyShipmentsQuery = useQuery({
    queryKey: shipmentKeys.list(orgId, 1, 'ready', warehouseId ?? 'all'),
    queryFn: () => fetchShipments({ orgId, page: 1, pageSize: 5, status: 'ready', warehouseId }),
    enabled: Boolean(orgId),
  });

  const stockWhQuery = useQuery({
    queryKey: analyticsKeys.stockByWh(orgId),
    queryFn: () => fetchStockByWarehouse(orgId),
    enabled: Boolean(orgId),
  });

  const trendQuery = useQuery({
    queryKey: analyticsKeys.trend(orgId, 14),
    queryFn: () => fetchMovementTrend(orgId, 14),
    enabled: Boolean(orgId),
  });

  const shpCountsQuery = useQuery({
    queryKey: analyticsKeys.shipmentCounts(orgId),
    queryFn: () => fetchShipmentStatusCounts(orgId),
    enabled: Boolean(orgId),
  });

  const lowStockQuery = useQuery({
    queryKey: analyticsKeys.lowStock(orgId),
    queryFn: () => fetchLowStock(orgId),
    enabled: Boolean(orgId),
  });

  const locationsQuery = useQuery({
    queryKey: trackingKeys.current(orgId),
    queryFn: () => fetchCurrentLocations(orgId),
    enabled: Boolean(orgId),
  });

  const trendSpark = (trendQuery.data ?? []).map((d) => Number(d.receipts) + Number(d.dispatches));

  const kpiCards = kpisQuery.data
    ? [
        {
          key: 'totalProducts',
          value: kpisQuery.data.total_products,
          icon: Boxes,
          tone: 'info' as const,
        },
        {
          key: 'totalUnits',
          value: kpisQuery.data.total_units,
          icon: Package,
          tone: 'neutral' as const,
        },
        {
          key: 'availableUnits',
          value: kpisQuery.data.available_units,
          icon: PackageCheck,
          tone: 'success' as const,
        },
        {
          key: 'incomingUnits',
          value: kpisQuery.data.incoming_units,
          icon: ArrowDownToLine,
          tone: 'info' as const,
        },
        {
          key: 'outgoingUnits',
          value: kpisQuery.data.outgoing_units,
          icon: ArrowUpFromLine,
          tone: 'warning' as const,
        },
        {
          key: 'activeShipments',
          value: kpisQuery.data.active_shipments,
          icon: Truck,
          tone: 'warning' as const,
        },
        {
          key: 'activeVehicles',
          value: kpisQuery.data.active_vehicles,
          icon: Navigation,
          tone: 'success' as const,
        },
        {
          key: 'recentMovements',
          value: kpisQuery.data.recent_movements,
          icon: Activity,
          tone: 'info' as const,
          sparkline: trendSpark,
        },
      ]
    : [];

  const showOnboarding =
    kpisQuery.data &&
    Number(kpisQuery.data.total_products) === 0 &&
    Number(kpisQuery.data.total_units) === 0;

  const canReceive = hasPermission(activeRole, 'inventory:receive');
  const canTransfer = hasPermission(activeRole, 'inventory:transfer');
  const canShip = hasPermission(activeRole, 'shipments:write');
  const isAdmin = activeRole === 'admin';
  const isManager = activeRole === 'warehouse_manager';
  const isInventory = activeRole === 'inventory_staff';
  const isLogistics = activeRole === 'logistics_staff';

  const headerTitle = isAdmin
    ? t('roleDashboards.admin.title')
    : isManager
      ? t('roleDashboards.manager.title')
      : isInventory
        ? t('roleDashboards.inventory.title')
        : isLogistics
          ? t('roleDashboards.logistics.title')
          : t('dashboard.title');

  const headerDescription = isAdmin
    ? t('roleDashboards.admin.subtitle')
    : isManager
      ? t('roleDashboards.manager.subtitle')
      : isInventory
        ? t('roleDashboards.inventory.subtitle')
        : isLogistics
          ? t('roleDashboards.logistics.subtitle')
          : t('dashboard.description');

  return (
    <div className="space-y-6">
      <PageHeader
        title={headerTitle}
        description={headerDescription}
        actions={
          <div className="flex flex-wrap gap-2">
            {canReceive ? (
              <Link to="/scan?mode=receive">
                <Button size="sm">{t('cvCapture.scanToReceive')}</Button>
              </Link>
            ) : null}
            {canShip ? (
              <Link to="/shipments?tab=shipments&action=new">
                <Button size="sm" variant={canReceive ? 'secondary' : 'primary'}>
                  {t('logistics.createShipment')}
                </Button>
              </Link>
            ) : null}
            {canTransfer ? (
              <Link to="/stock?tab=items&action=transfer">
                <Button size="sm" variant="ghost">
                  {t('inventory.transferStock')}
                </Button>
              </Link>
            ) : null}
            {isLogistics ? (
              <Link to="/m/driver">
                <Button size="sm" variant="secondary">
                  {t('queue.driverTrips')}
                </Button>
              </Link>
            ) : null}
          </div>
        }
      />

      {isAdmin ? <AdminTechnicalOverview /> : null}
      {isManager ? <ManagerSignalsPanel /> : null}

      {isLogistics ? (
        <LogisticsStaffWorkspace />
      ) : (
        <>

      {showOnboarding ? (
        <Card className="border-[var(--color-info-border)] bg-[var(--color-info-bg)]/30">
          <CardHeader>
            <div>
              <CardTitle>{t('setupChecklist.title')}</CardTitle>
              <CardDescription>{t('setupChecklist.description')}</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            {[
              { label: t('setupChecklist.stepWarehouse'), to: '/stock?tab=locations&manage=warehouses' },
              { label: t('setupChecklist.stepProduct'), to: '/stock?tab=items' },
              { label: t('setupChecklist.stepStock'), to: '/stock?tab=items&action=receive' },
            ].map((step) => (
              <Link
                key={step.label}
                to={step.to}
                className="flex items-center justify-between rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-sm font-medium text-[var(--color-text)] hover:border-[var(--color-primary)]"
              >
                <span>{step.label}</span>
                <ArrowRight className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              </Link>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {isInventory ? <InventoryStaffWorkspace /> : null}

      {/* Live Operations Pipeline Strip */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">{t('pipeline.title')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {[
              {
                label: t('pipeline.incoming'),
                value: kpisQuery.data?.incoming_units ?? 0,
                to: '/stock?tab=items',
              },
              {
                label: t('pipeline.inStock'),
                value: kpisQuery.data?.total_units ?? 0,
                to: '/stock?tab=items',
              },
              {
                label: t('pipeline.reserved'),
                value: kpisQuery.data?.outgoing_units ?? 0,
                to: '/shipments?tab=shipments&status=ready',
              },
              {
                label: t('pipeline.dispatched'),
                value:
                  (shpCountsQuery.data ?? []).find((s) => s.status === 'dispatched')?.count ?? 0,
                to: '/shipments?tab=shipments&status=dispatched',
              },
              {
                label: t('pipeline.inTransit'),
                value:
                  (shpCountsQuery.data ?? []).find((s) => s.status === 'in_transit')?.count ?? 0,
                to: '/shipments?tab=shipments&status=in_transit',
              },
              {
                label: t('pipeline.delivered'),
                value:
                  (shpCountsQuery.data ?? []).find((s) => s.status === 'delivered')?.count ?? 0,
                to: '/shipments?tab=shipments&status=delivered',
              },
            ].map((seg) => (
              <Link
                key={seg.label}
                to={seg.to}
                className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3 transition-colors hover:border-[var(--color-primary)]"
              >
                <div className="text-xs font-medium text-[var(--color-text-muted)]">
                  {seg.label}
                </div>
                <div className="mt-1 text-xl font-bold text-[var(--color-text)]">
                  {formatNumber(Number(seg.value), i18n.language)}
                </div>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Needs Attention Work Queue */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-sm">{t('queue.title')}</CardTitle>
          <Link to="/scan?tab=detections" className="text-xs font-medium text-[var(--color-primary)]">
            {t('queue.cvDetections')}
          </Link>
        </CardHeader>
        <CardContent>
          {(readyShipmentsQuery.data?.rows ?? []).length === 0 &&
          (lowStockQuery.data ?? []).length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">{t('queue.empty')}</p>
          ) : (
            <div className="divide-y divide-[var(--color-border)]">
              {(readyShipmentsQuery.data?.rows ?? []).map((shp) => (
                <div key={shp.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-[var(--color-text)]">
                      {shp.shipment_number}
                    </div>
                    <div className="truncate text-xs text-[var(--color-text-muted)]">
                      {shp.destination_address}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => openDrawer('shipment', shp.id)}
                  >
                    {t('queue.dispatch')}
                  </Button>
                </div>
              ))}
              {(lowStockQuery.data ?? []).slice(0, 4).map((item) => (
                <div
                  key={item.product_id}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-[var(--color-text)]">
                      {item.product_name}
                    </div>
                    <div className="truncate text-xs text-[var(--color-text-muted)]">
                      {item.sku}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => openDrawer('product', item.product_id)}
                  >
                    {t('queue.restock')}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {kpisQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : kpisQuery.error ? (
        <ErrorState
          message={t(mapAppError(kpisQuery.error).messageKey)}
          onRetry={() => void kpisQuery.refetch()}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {kpiCards.map((card) => (
            <KpiCard
              key={card.key}
              label={t(`dashboard.kpis.${card.key}`)}
              value={formatNumber(Number(card.value), i18n.language)}
              icon={card.icon}
              tone={card.tone}
              sparkline={card.sparkline}
            />
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t('dashboard.stockByWarehouse')}</CardTitle>
          </CardHeader>
          <CardContent>
            {stockWhQuery.isLoading ? (
              <LoadingState />
            ) : stockWhQuery.error ? (
              <ErrorState
                message={t(mapAppError(stockWhQuery.error).messageKey)}
                onRetry={() => void stockWhQuery.refetch()}
              />
            ) : (stockWhQuery.data ?? []).length === 0 ? (
              <EmptyState />
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stockWhQuery.data} margin={{ bottom: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis
                      dataKey="warehouse_name"
                      interval={0}
                      tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
                    />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }} />
                    <Tooltip />
                    <Bar dataKey="total_on_hand" fill="#2563eb" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="total_available" fill="#0d9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('dashboard.movementTrend')}</CardTitle>
          </CardHeader>
          <CardContent>
            {trendQuery.isLoading ? (
              <LoadingState />
            ) : trendQuery.error ? (
              <ErrorState
                message={t(mapAppError(trendQuery.error).messageKey)}
                onRetry={() => void trendQuery.refetch()}
              />
            ) : (trendQuery.data ?? []).length === 0 ? (
              <EmptyState />
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendQuery.data}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis
                      dataKey="bucket_date"
                      tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
                    />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="receipts"
                      stroke="#0d9488"
                      fill="#0d9488"
                      fillOpacity={0.2}
                    />
                    <Area
                      type="monotone"
                      dataKey="dispatches"
                      stroke="#2563eb"
                      fill="#2563eb"
                      fillOpacity={0.2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>{t('dashboard.shipmentOverview')}</CardTitle>
          </CardHeader>
          <CardContent>
            {shpCountsQuery.isLoading ? (
              <LoadingState />
            ) : shpCountsQuery.error ? (
              <ErrorState
                message={t(mapAppError(shpCountsQuery.error).messageKey)}
                onRetry={() => void shpCountsQuery.refetch()}
              />
            ) : (shpCountsQuery.data ?? []).length === 0 ? (
              <EmptyState />
            ) : (
              <ul className="divide-y divide-[var(--color-border)] text-sm">
                {(shpCountsQuery.data ?? []).map((item) => (
                  <li key={item.status} className="flex items-center justify-between py-2.5">
                    <span className="text-[var(--color-text-muted)]">
                      {t(`logistics.shipmentStatus.${item.status}`)}
                    </span>
                    <Badge variant="neutral">
                      {formatNumber(Number(item.count), i18n.language)}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('dashboard.lowStock')}</CardTitle>
          </CardHeader>
          <CardContent>
            {lowStockQuery.isLoading ? (
              <LoadingState />
            ) : lowStockQuery.error ? (
              <ErrorState
                message={t(mapAppError(lowStockQuery.error).messageKey)}
                onRetry={() => void lowStockQuery.refetch()}
              />
            ) : (lowStockQuery.data ?? []).length === 0 ? (
              <EmptyState />
            ) : (
              <ul className="divide-y divide-[var(--color-border)] text-sm">
                {(lowStockQuery.data ?? []).map((item) => (
                  <li key={item.product_id} className="py-2.5">
                    <Link
                      to={`/inventory/products/${item.product_id}`}
                      className="flex items-center justify-between gap-2 hover:underline"
                    >
                      <span className="truncate font-medium text-[var(--color-text)]">
                        {item.product_name}
                      </span>
                      <Badge variant="critical">
                        {formatNumber(Number(item.total_available), i18n.language)}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('dashboard.liveMiniMap')}</CardTitle>
          </CardHeader>
          <CardContent>
            <BaseMap className="h-56 w-full rounded-lg border border-[var(--color-border)]" zoom={5}>
              {(locationsQuery.data ?? []).map((loc) => (
                <VehicleMarker
                  key={loc.vehicle_id}
                  latitude={loc.latitude}
                  longitude={loc.longitude}
                  label={loc.vehicle_id}
                  status={classifyFreshness(loc.recorded_at)}
                />
              ))}
            </BaseMap>
          </CardContent>
        </Card>
      </div>
        </>
      )}
    </div>
  );
}
