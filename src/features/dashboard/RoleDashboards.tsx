import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Boxes,
  Clock,
  Navigation,
  ShieldCheck,
  Truck,
  Users,
  Warehouse,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { useEntityDrawer } from '@/components/drawer/EntityDrawer';
import { EmptyState, LoadingState } from '@/components/feedback/StateViews';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { SmartExpiryRemindersCard } from '@/components/inventory/SmartExpiryRemindersCard';
import { BaseMap } from '@/components/maps/BaseMap';
import { VehicleMarker } from '@/components/maps/MapLayers';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { ExecutiveApprovalsPanel } from '@/features/dashboard/ExecutiveApprovalsPanel';
import { LogisticsWorkflowPanel } from '@/features/dashboard/LogisticsWorkflowPanel';
import { useOrgRealtimeSync } from '@/hooks/useOrgRealtimeSync';
import { classifyFreshness } from '@/lib/tracking/freshness';
import { formatDateTime, formatNumber } from '@/lib/utils/formatters';
import { analyticsKeys, fetchAlertsFeed } from '@/services/analytics.service';
import { auditKeys, fetchAuditLogs } from '@/services/audit.service';
import {
  fetchBatchExpiryStatuses,
  fetchProductConditions,
  integrationKeys,
} from '@/services/integrations.service';
import { fetchOrganizationMembers } from '@/services/organization.service';
import { fetchShipments, shipmentKeys } from '@/services/shipment.service';
import { fetchCurrentLocations, trackingKeys } from '@/services/tracking.service';
import { fetchVehicles, vehicleKeys } from '@/services/vehicle.service';
import { fetchLocationOccupancy, warehouseKeys } from '@/services/warehouse.service';

export function AdminTechnicalOverview() {
  const { t, i18n } = useTranslation();
  const { activeOrg, activeRole } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const realtimeState = useOrgRealtimeSync(orgId);

  const alertsQuery = useQuery({
    queryKey: analyticsKeys.alerts(orgId),
    queryFn: () => fetchAlertsFeed(orgId),
    enabled: Boolean(orgId),
  });
  const criticalAlertCount = (alertsQuery.data ?? []).filter((a) => a.severity === 'critical').length;
  const totalAlertCount = (alertsQuery.data ?? []).length;
  const membersQuery = useQuery({
    queryKey: ['organization-members', orgId, 1, ''],
    queryFn: () => fetchOrganizationMembers(orgId, 1, 50, ''),
    enabled: Boolean(orgId),
  });
  const auditQuery = useQuery({
    queryKey: auditKeys.list(orgId, activeRole, 5),
    queryFn: () => fetchAuditLogs(orgId, activeRole, 5, 0),
    enabled: Boolean(orgId),
  });

  return (
    <section aria-label={t('roleDashboards.admin.title')} className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <ShieldCheck className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{t('roleDashboards.admin.systemHealth')}</span>
            </CardTitle>
            <CardDescription>{t('roleDashboards.admin.systemHealthDesc')}</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <StatusBadge
              status={realtimeState === 'live' ? 'healthy' : 'pending'}
              label={t(`realtime.${realtimeState}`)}
            />
            <Link
              to="/settings?tab=health"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-primary)] hover:underline"
            >
              <span>{t('roleDashboards.admin.inspect')}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <AlertTriangle
                className={
                  criticalAlertCount > 0
                    ? 'h-4 w-4 text-[var(--color-critical)]'
                    : 'h-4 w-4 text-[var(--color-warning)]'
                }
                aria-hidden="true"
              />
              <span>{t('roleDashboards.admin.openAlerts')}</span>
            </CardTitle>
            <CardDescription>{t('roleDashboards.admin.openAlertsDesc')}</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xl font-bold text-[var(--color-text)]">
                {formatNumber(totalAlertCount, i18n.language)}
              </span>
              {criticalAlertCount > 0 ? (
                <Badge variant="critical">
                  {t('roleDashboards.admin.criticalCount', { count: criticalAlertCount })}
                </Badge>
              ) : null}
            </div>
            <Link
              to="/insights?tab=alerts"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-primary)] hover:underline"
            >
              <span>{t('roleDashboards.admin.reviewAlerts')}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Users className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{t('roleDashboards.admin.users')}</span>
            </CardTitle>
            <CardDescription>{t('roleDashboards.admin.usersDesc')}</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <span className="text-xl font-bold text-[var(--color-text)]">
              {formatNumber(membersQuery.data?.total ?? 0, i18n.language)}
            </span>
            <Link
              to="/settings?tab=people"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-primary)] hover:underline"
            >
              <span>{t('roleDashboards.admin.manage')}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>
      </div>

      <ExecutiveApprovalsPanel />

      <SmartExpiryRemindersCard />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Activity className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{t('roleDashboards.admin.recentAudit')}</span>
            </CardTitle>
          </div>
          <Link
            to="/settings?tab=audit"
            className="text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            {t('roleDashboards.viewAll')}
          </Link>
        </CardHeader>
        <CardContent>
          {auditQuery.isLoading ? (
            <LoadingState />
          ) : (auditQuery.data ?? []).length === 0 ? (
            <EmptyState description={t('audit.empty')} />
          ) : (
            <div className="divide-y divide-[var(--color-border)] text-sm">
              {(auditQuery.data ?? []).map((entry) => (
                <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <span className="font-medium text-[var(--color-text)]">
                      {entry.actor_name || entry.actor_email || t('audit.systemActor')}
                    </span>
                    <span className="mx-1.5 text-[var(--color-text-subtle)]">
                      {String.fromCharCode(183)}
                    </span>
                    <Badge variant="neutral">{entry.action}</Badge>
                  </div>
                  <span className="text-xs text-[var(--color-text-muted)]">
                    {formatDateTime(entry.created_at, i18n.language)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

export function ManagerSignalsPanel() {
  const { t, i18n } = useTranslation();
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id ?? '';

  const occupancyQuery = useQuery({
    queryKey: warehouseKeys.occupancy(orgId),
    queryFn: () => fetchLocationOccupancy(orgId),
    enabled: Boolean(orgId),
  });
  const expiryQuery = useQuery({
    queryKey: integrationKeys.expiry(orgId),
    queryFn: () => fetchBatchExpiryStatuses(orgId),
    enabled: Boolean(orgId),
  });
  const conditionQuery = useQuery({
    queryKey: integrationKeys.conditions(orgId),
    queryFn: () => fetchProductConditions(orgId),
    enabled: Boolean(orgId),
  });

  const expiryAlerts = (expiryQuery.data ?? []).filter((e) => e.status !== 'ok');
  const conditionAlerts = (conditionQuery.data ?? []).filter((c) => c.condition !== 'normal');
  const avgOccupancy =
    (occupancyQuery.data ?? []).length > 0
      ? Math.round(
          (occupancyQuery.data ?? []).reduce((sum, l) => sum + Number(l.occupancy_pct), 0) /
            (occupancyQuery.data ?? []).length,
        )
      : 0;

  const avgOccupancyText = `${avgOccupancy}%`;

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Warehouse className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
            <span>{t('roleDashboards.manager.utilization')}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="text-2xl font-bold text-[var(--color-text)]">{avgOccupancyText}</div>
          <Link
            to="/stock?tab=locations&view=occupancy"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            <span>{t('roleDashboards.manager.viewLocations')}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Clock className="h-4 w-4 text-[var(--color-warning)]" aria-hidden="true" />
            <span>{t('roleDashboards.manager.expiryAlerts')}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="text-2xl font-bold text-[var(--color-text)]">
            {formatNumber(expiryAlerts.length, i18n.language)}
          </div>
          <Link
            to="/stock?tab=conditions"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            <span>{t('roleDashboards.manager.reviewExpiry')}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <AlertTriangle className="h-4 w-4 text-[var(--color-critical)]" aria-hidden="true" />
            <span>{t('roleDashboards.manager.conditionAlerts')}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="text-2xl font-bold text-[var(--color-text)]">
            {formatNumber(conditionAlerts.length, i18n.language)}
          </div>
          <Link
            to="/stock?tab=conditions"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            <span>{t('roleDashboards.manager.reviewConditions')}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

export function InventoryStaffWorkspace() {
  const { t, i18n } = useTranslation();
  const { activeOrg } = useAuth();
  const { openDrawer } = useEntityDrawer();
  const orgId = activeOrg?.id ?? '';
  const formatLocMeta = (whName: string, pct: number | null) => `${whName} · ${Math.round(Number(pct ?? 0))}%`;

  const occupancyQuery = useQuery({
    queryKey: warehouseKeys.occupancy(orgId),
    queryFn: () => fetchLocationOccupancy(orgId),
    enabled: Boolean(orgId),
  });
  const expiryQuery = useQuery({
    queryKey: integrationKeys.expiry(orgId),
    queryFn: () => fetchBatchExpiryStatuses(orgId),
    enabled: Boolean(orgId),
  });
  const conditionQuery = useQuery({
    queryKey: integrationKeys.conditions(orgId),
    queryFn: () => fetchProductConditions(orgId),
    enabled: Boolean(orgId),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="lg:col-span-2">
        <SmartExpiryRemindersCard />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Boxes className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
            <span>{t('roleDashboards.inventory.storageLocations')}</span>
          </CardTitle>
          <Link
            to="/stock?tab=locations"
            className="text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            {t('roleDashboards.viewAll')}
          </Link>
        </CardHeader>
        <CardContent>
          {(occupancyQuery.data ?? []).length === 0 ? (
            <EmptyState />
          ) : (
            <div className="space-y-3">
              {(occupancyQuery.data ?? []).slice(0, 5).map((loc) => (
                <div key={loc.location_id} className="space-y-1 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openDrawer('location', loc.location_id)}
                      className="cursor-pointer font-medium text-[var(--color-primary)] hover:underline"
                    >
                      {loc.location_code}
                    </button>
                    <span className="text-xs text-[var(--color-text-muted)]">
                      {formatLocMeta(loc.warehouse_name, loc.occupancy_pct)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-surface-muted)]">
                    <div
                      className="h-full rounded-full bg-[var(--color-primary)]"
                      style={{ width: `${Math.min(100, Math.max(0, Number(loc.occupancy_pct)))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <AlertTriangle className="h-4 w-4 text-[var(--color-warning)]" aria-hidden="true" />
            <span>{t('roleDashboards.inventory.expiryAndConditions')}</span>
          </CardTitle>
          <Link
            to="/stock?tab=conditions"
            className="text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            {t('roleDashboards.viewAll')}
          </Link>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {(expiryQuery.data ?? []).filter((e) => e.status !== 'ok').length === 0 &&
          (conditionQuery.data ?? []).filter((c) => c.condition !== 'normal').length === 0 ? (
            <EmptyState description={t('roleDashboards.inventory.noAlerts')} />
          ) : (
            <div className="divide-y divide-[var(--color-border)]">
              {(expiryQuery.data ?? [])
                .filter((e) => e.status !== 'ok')
                .slice(0, 3)
                .map((e) => (
                  <div key={e.batch_id} className="flex items-center justify-between gap-2 py-2">
                    <span className="font-mono text-xs text-[var(--color-text)]">{e.batch_id}</span>
                    <StatusBadge
                      status={e.status === 'expired' ? 'critical' : 'pending'}
                      label={t(`expiryStatus.${e.status}`)}
                    />
                  </div>
                ))}
              {(conditionQuery.data ?? [])
                .filter((c) => c.condition !== 'normal')
                .slice(0, 3)
                .map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => openDrawer('product', c.product_id)}
                        className="cursor-pointer truncate font-medium text-[var(--color-primary)] hover:underline"
                      >
                        {c.product_name || c.sku || c.product_id}
                      </button>
                      {c.location_code ? (
                        <div className="text-xs text-[var(--color-text-muted)]">
                          {c.location_code}
                        </div>
                      ) : null}
                    </div>
                    <StatusBadge
                      status={c.condition === 'damaged' || c.condition === 'quarantined' ? 'critical' : 'pending'}
                      label={t(`conditions.status.${c.condition}`)}
                    />
                  </div>
                ))}
            </div>
          )}
          <div className="pt-2 text-xs text-[var(--color-text-muted)]">
            {t('roleDashboards.inventory.expiryTrackedCount', {
              count: formatNumber((expiryQuery.data ?? []).length, i18n.language),
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function LogisticsStaffWorkspace() {
  const { t, i18n } = useTranslation();
  const { activeOrg } = useAuth();
  const { openDrawer } = useEntityDrawer();
  const orgId = activeOrg?.id ?? '';

  const shipmentsQuery = useQuery({
    queryKey: shipmentKeys.list(orgId, 1, '', 'all'),
    queryFn: () => fetchShipments({ orgId, page: 1, pageSize: 20 }),
    enabled: Boolean(orgId),
  });
  const vehiclesQuery = useQuery({
    queryKey: vehicleKeys.list(orgId, 1, ''),
    queryFn: () => fetchVehicles(orgId, 1, 20),
    enabled: Boolean(orgId),
  });
  const locationsQuery = useQuery({
    queryKey: trackingKeys.current(orgId),
    queryFn: () => fetchCurrentLocations(orgId),
    enabled: Boolean(orgId),
  });

  const rows = shipmentsQuery.data?.rows ?? [];
  const pendingDispatch = rows.filter((s) => s.shipment_status === 'ready' || s.shipment_status === 'assigned');
  const inTransit = rows.filter((s) => s.shipment_status === 'dispatched' || s.shipment_status === 'in_transit');
  const failed = rows.filter((s) => s.shipment_status === 'delivery_failed');
  const availableVehicles = (vehiclesQuery.data?.rows ?? []).filter((v) => v.operational_status === 'available');

  return (
    <div className="space-y-6">
      <LogisticsWorkflowPanel />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium text-[var(--color-text-muted)]">
              {t('roleDashboards.logistics.pendingDispatch')}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-[var(--color-text)]">
            {formatNumber(pendingDispatch.length, i18n.language)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium text-[var(--color-text-muted)]">
              {t('roleDashboards.logistics.inTransit')}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-[var(--color-primary)]">
            {formatNumber(inTransit.length, i18n.language)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium text-[var(--color-text-muted)]">
              {t('roleDashboards.logistics.delayedOrFailed')}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-[var(--color-critical)]">
            {formatNumber(failed.length, i18n.language)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium text-[var(--color-text-muted)]">
              {t('roleDashboards.logistics.availableVehicles')}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-[var(--color-success)]">
            {formatNumber(availableVehicles.length, i18n.language)}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Truck className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{t('roleDashboards.logistics.activeShipments')}</span>
            </CardTitle>
            <Link
              to="/shipments?tab=shipments"
              className="text-xs font-medium text-[var(--color-primary)] hover:underline"
            >
              {t('roleDashboards.viewAll')}
            </Link>
          </CardHeader>
          <CardContent>
            {shipmentsQuery.isLoading ? (
              <LoadingState />
            ) : rows.length === 0 ? (
              <EmptyState />
            ) : (
              <div className="divide-y divide-[var(--color-border)] text-sm">
                {rows.slice(0, 6).map((shp) => (
                  <div key={shp.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => openDrawer('shipment', shp.id)}
                        className="cursor-pointer font-semibold text-[var(--color-primary)] hover:underline"
                      >
                        {shp.shipment_number}
                      </button>
                      <div className="truncate text-xs text-[var(--color-text-muted)]">
                        {shp.destination_address}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openDrawer('shipment', shp.id)}
                    >
                      {t(`shipments.status.${shp.shipment_status}`)}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Navigation className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{t('dashboard.liveMiniMap')}</span>
            </CardTitle>
            <Link
              to="/shipments?tab=map"
              className="text-xs font-medium text-[var(--color-primary)] hover:underline"
            >
              {t('roleDashboards.viewAll')}
            </Link>
          </CardHeader>
          <CardContent>
            <BaseMap className="h-64 w-full rounded-lg border border-[var(--color-border)]" zoom={5}>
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
    </div>
  );
}

