import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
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
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/StateViews';
import { BaseMap } from '@/components/maps/BaseMap';
import { VehicleMarker } from '@/components/maps/MapLayers';
import { PageHeader } from '@/components/navigation/PageHeader';
import { mapAppError } from '@/lib/errors';
import { formatNumber } from '@/lib/utils/formatters';
import {
  analyticsKeys,
  fetchDashboardKpis,
  fetchLowStock,
  fetchMovementTrend,
  fetchShipmentStatusCounts,
  fetchStockByWarehouse,
} from '@/services/analytics.service';
import { fetchCurrentLocations, trackingKeys } from '@/services/tracking.service';

export function DashboardPage() {
  const { t, i18n } = useTranslation();
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id ?? '';

  const kpisQuery = useQuery({
    queryKey: analyticsKeys.kpis(orgId),
    queryFn: () => fetchDashboardKpis(orgId),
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

  const kpiCards = kpisQuery.data
    ? [
        { key: 'totalProducts', value: kpisQuery.data.total_products },
        { key: 'totalUnits', value: kpisQuery.data.total_units },
        { key: 'availableUnits', value: kpisQuery.data.available_units },
        { key: 'incomingUnits', value: kpisQuery.data.incoming_units },
        { key: 'outgoingUnits', value: kpisQuery.data.outgoing_units },
        { key: 'activeShipments', value: kpisQuery.data.active_shipments },
        { key: 'activeVehicles', value: kpisQuery.data.active_vehicles },
        { key: 'recentMovements', value: kpisQuery.data.recent_movements },
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageHeader title={t('dashboard.title')} description={t('dashboard.description')} />

      {kpisQuery.isLoading ? (
        <LoadingState />
      ) : kpisQuery.error ? (
        <ErrorState
          message={t(mapAppError(kpisQuery.error).messageKey)}
          onRetry={() => void kpisQuery.refetch()}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {kpiCards.map((card) => (
            <div
              key={card.key}
              className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-xs"
            >
              <div className="text-xs font-medium text-[var(--color-text-muted)]">
                {t(`dashboard.kpis.${card.key}`)}
              </div>
              <div className="mt-1 text-2xl font-bold text-[var(--color-primary)]">
                {formatNumber(Number(card.value), i18n.language)}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <h3 className="mb-3 text-sm font-semibold">{t('dashboard.stockByWarehouse')}</h3>
          {stockWhQuery.isLoading ? (
            <LoadingState />
          ) : stockWhQuery.error ? (
            <ErrorState message={t(mapAppError(stockWhQuery.error).messageKey)} />
          ) : (stockWhQuery.data ?? []).length === 0 ? (
            <EmptyState />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stockWhQuery.data}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="warehouse_name" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="total_on_hand" fill="#0f2744" />
                  <Bar dataKey="total_available" fill="#15803d" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <h3 className="mb-3 text-sm font-semibold">{t('dashboard.movementTrend')}</h3>
          {trendQuery.isLoading ? (
            <LoadingState />
          ) : trendQuery.error ? (
            <ErrorState message={t(mapAppError(trendQuery.error).messageKey)} />
          ) : (trendQuery.data ?? []).length === 0 ? (
            <EmptyState />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendQuery.data}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="bucket_date" />
                  <YAxis />
                  <Tooltip />
                  <Area type="monotone" dataKey="receipts" stroke="#15803d" fill="#dcfce7" />
                  <Area type="monotone" dataKey="dispatches" stroke="#0f2744" fill="#cbd5e1" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <h3 className="mb-3 text-sm font-semibold">{t('dashboard.shipmentOverview')}</h3>
          {shpCountsQuery.isLoading ? (
            <LoadingState />
          ) : (shpCountsQuery.data ?? []).length === 0 ? (
            <EmptyState />
          ) : (
            <ul className="divide-y divide-[var(--color-border)] text-sm">
              {(shpCountsQuery.data ?? []).map((item) => (
                <li key={item.status} className="flex justify-between py-2">
                  <span>{t(`logistics.shipmentStatus.${item.status}`)}</span>
                  <span className="font-semibold">
                    {formatNumber(Number(item.count), i18n.language)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <h3 className="mb-3 text-sm font-semibold">{t('dashboard.lowStock')}</h3>
          {lowStockQuery.isLoading ? (
            <LoadingState />
          ) : (lowStockQuery.data ?? []).length === 0 ? (
            <EmptyState />
          ) : (
            <ul className="divide-y divide-[var(--color-border)] text-sm">
              {(lowStockQuery.data ?? []).map((item) => (
                <li key={item.product_id} className="flex justify-between py-2">
                  <span>{item.product_name}</span>
                  <span className="font-semibold text-[var(--color-critical)]">
                    {formatNumber(Number(item.total_available), i18n.language)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <h3 className="mb-3 text-sm font-semibold">{t('dashboard.liveMiniMap')}</h3>
          <BaseMap className="h-56 w-full rounded-md border border-[var(--color-border)]" zoom={5}>
            {(locationsQuery.data ?? []).map((loc) => (
              <VehicleMarker
                key={loc.vehicle_id}
                latitude={loc.latitude}
                longitude={loc.longitude}
                label={loc.vehicle_id}
              />
            ))}
          </BaseMap>
        </div>
      </div>
    </div>
  );
}
