import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Boxes, Clock, IndianRupee, Truck } from 'lucide-react';
import { useMemo, useState } from 'react';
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
import { PageHeader } from '@/components/navigation/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { KpiCard } from '@/components/ui/KpiCard';
import { mapAppError } from '@/lib/errors';
import { cn } from '@/lib/utils/cn';
import { buildCsvContent, formatNumber } from '@/lib/utils/formatters';
import {
  analyticsKeys,
  fetchLowStock,
  fetchMovementTrend,
  fetchShipmentStatusCounts,
  fetchStockByWarehouse,
  type MovementTrendItem,
  type ShipmentStatusCountItem,
  type StockByWarehouseItem,
} from '@/services/analytics.service';
import { fetchBatches, inventoryKeys } from '@/services/inventory.service';
import { fetchWarehouses, warehouseKeys } from '@/services/warehouse.service';

export type ReportSection = 'inventory' | 'shipments' | 'operations';
const DATE_RANGE_OPTIONS = [7, 30, 90] as const;

function InsightsEmptyState({
  title,
  ctaLabel,
}: {
  title: string;
  ctaLabel: string;
}) {
  return (
    <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] p-6 text-center sm:p-8">
      {/* Skeleton chart outline */}
      <div
        aria-hidden="true"
        className="mx-auto mb-5 flex h-28 max-w-md items-end justify-center gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)]/60 px-6 pt-6 pb-3"
      >
        <div className="h-[35%] w-7 rounded-t bg-[var(--color-border-strong)]/50" />
        <div className="h-[62%] w-7 rounded-t bg-[var(--color-border-strong)]/50" />
        <div className="h-[48%] w-7 rounded-t bg-[var(--color-border-strong)]/50" />
        <div className="h-[80%] w-7 rounded-t bg-[var(--color-border-strong)]/50" />
        <div className="h-[55%] w-7 rounded-t bg-[var(--color-border-strong)]/50" />
        <div className="h-[70%] w-7 rounded-t bg-[var(--color-border-strong)]/50" />
      </div>
      <p className="mx-auto max-w-md text-sm font-medium text-[var(--color-text)]">{title}</p>
      <Link
        to="/stock"
        className="mt-4 inline-flex items-center gap-2 rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)]"
      >
        <Boxes className="h-4 w-4" aria-hidden="true" />
        <span>{ctaLabel}</span>
      </Link>
    </div>
  );
}

export function ReportsPage({ section }: { section?: ReportSection }) {
  const { t, i18n } = useTranslation();
  const { activeOrg } = useAuth();
  const { warehouseId: scopedWarehouseId } = useWarehouseScope();
  const orgId = activeOrg?.id ?? '';
  const [localType, setLocalType] = useState<ReportSection>('inventory');
  const [dateRange, setDateRange] = useState<(typeof DATE_RANGE_OPTIONS)[number]>(30);
  const [selectedWhId, setSelectedWhId] = useState<string>(() => scopedWarehouseId ?? 'all');
  const [referenceNowMs] = useState(() => Date.now());
  const activeSection = section ?? localType;

  const warehousesQuery = useQuery({
    queryKey: warehouseKeys.list(orgId, 1, ''),
    queryFn: () => fetchWarehouses(orgId, 1, 100),
    enabled: Boolean(orgId),
  });

  const stockWhQuery = useQuery({
    queryKey: analyticsKeys.stockByWh(orgId),
    queryFn: () => fetchStockByWarehouse(orgId),
    enabled: Boolean(orgId),
  });

  const shpCountsQuery = useQuery({
    queryKey: analyticsKeys.shipmentCounts(orgId),
    queryFn: () => fetchShipmentStatusCounts(orgId),
    enabled: Boolean(orgId),
  });

  const trendQuery = useQuery({
    queryKey: analyticsKeys.trend(orgId, dateRange),
    queryFn: () => fetchMovementTrend(orgId, dateRange),
    enabled: Boolean(orgId) && activeSection === 'operations',
  });

  const lowStockQuery = useQuery({
    queryKey: analyticsKeys.lowStock(orgId),
    queryFn: () => fetchLowStock(orgId),
    enabled: Boolean(orgId),
  });

  const batchesQuery = useQuery({
    queryKey: inventoryKeys.batches(orgId),
    queryFn: () => fetchBatches(orgId),
    enabled: Boolean(orgId),
  });

  const filteredStockRows = useMemo(() => {
    const rows = stockWhQuery.data ?? [];
    if (selectedWhId === 'all') return rows;
    return rows.filter((r) => r.warehouse_id === selectedWhId);
  }, [stockWhQuery.data, selectedWhId]);

  const expiringIn30Count = useMemo(() => {
    const limit = referenceNowMs + 30 * 24 * 60 * 60 * 1000;
    return (batchesQuery.data ?? []).filter((b) => {
      if (!b.expiry_date) return false;
      const ms = Date.parse(b.expiry_date);
      return Number.isFinite(ms) && ms >= referenceNowMs && ms <= limit;
    }).length;
  }, [batchesQuery.data, referenceNowMs]);

  const inTransitCount = useMemo(() => {
    const match = (shpCountsQuery.data ?? []).find((r) => r.status === 'in_transit');
    return Number(match?.count ?? 0);
  }, [shpCountsQuery.data]);

  const handleExportCsv = () => {
    let csv = '';
    if (activeSection === 'inventory') {
      const rows = filteredStockRows.map((r) => [
        r.warehouse_name,
        r.total_on_hand,
        r.total_available,
      ]);
      csv = buildCsvContent(['Warehouse', 'On Hand', 'Available'], rows, 500);
    } else if (activeSection === 'shipments') {
      const rows = (shpCountsQuery.data ?? []).map((r) => [r.status, r.count]);
      csv = buildCsvContent(['Status', 'Count'], rows, 500);
    } else {
      const rows = (trendQuery.data ?? []).map((r) => [
        r.bucket_date,
        r.receipts,
        r.dispatches,
        r.transfers,
      ]);
      csv = buildCsvContent(['Date', 'Receipts', 'Dispatches', 'Transfers'], rows, 500);
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `supply-sarthi-${activeSection}-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const inventoryColumns: DataTableColumn<StockByWarehouseItem>[] = [
    { key: 'wh', header: t('inventory.warehouse'), render: (r) => r.warehouse_name },
    {
      key: 'onHand',
      header: t('inventory.onHand'),
      render: (r) => formatNumber(Number(r.total_on_hand), i18n.language),
    },
    {
      key: 'avail',
      header: t('inventory.available'),
      render: (r) => formatNumber(Number(r.total_available), i18n.language),
    },
  ];

  const shipmentColumns: DataTableColumn<ShipmentStatusCountItem>[] = [
    { key: 'status', header: t('shipments.statusLabel'), render: (r) => t(`shipments.status.${r.status}`) },
    {
      key: 'count',
      header: t('inventory.quantity'),
      render: (r) => formatNumber(Number(r.count), i18n.language),
    },
  ];

  const operationsColumns: DataTableColumn<MovementTrendItem>[] = [
    { key: 'date', header: t('movements.timestamp'), render: (r) => r.bucket_date },
    {
      key: 'receipts',
      header: t('pipeline.incoming'),
      render: (r) => formatNumber(Number(r.receipts), i18n.language),
    },
    {
      key: 'dispatches',
      header: t('pipeline.dispatched'),
      render: (r) => formatNumber(Number(r.dispatches), i18n.language),
    },
    {
      key: 'transfers',
      header: t('drawer.transferHere'),
      render: (r) => formatNumber(Number(r.transfers), i18n.language),
    },
  ];

  const headerTitle =
    activeSection === 'shipments'
      ? t('reports.shipmentSummary')
      : activeSection === 'operations'
        ? t('reports.movementTrendDays', { days: dateRange })
        : t('reports.inventorySummary');

  const activeRowsLoading =
    activeSection === 'inventory'
      ? stockWhQuery.isLoading
      : activeSection === 'shipments'
        ? shpCountsQuery.isLoading
        : trendQuery.isLoading;

  const activeRowCount =
    activeSection === 'inventory'
      ? filteredStockRows.length
      : activeSection === 'shipments'
        ? (shpCountsQuery.data?.length ?? 0)
        : (trendQuery.data?.length ?? 0);

  const showEmptyInsights = !activeRowsLoading && activeRowCount === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={headerTitle}
        description={t('reports.description')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label={t('reports.dateRangeLabel')}
              className="inline-flex rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-0.5"
            >
              {DATE_RANGE_OPTIONS.map((days) => (
                <button
                  key={days}
                  type="button"
                  aria-pressed={dateRange === days}
                  onClick={() => setDateRange(days)}
                  className={cn(
                    'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    dateRange === days
                      ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-xs'
                      : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
                  )}
                >
                  {t('reports.rangeDays', { days })}
                </button>
              ))}
            </div>

            <select
              aria-label={t('warehouseScope.label')}
              value={selectedWhId}
              onChange={(e) => setSelectedWhId(e.target.value)}
              className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
            >
              <option value="all">{t('warehouseScope.all')}</option>
              {(warehousesQuery.data?.rows ?? []).map((wh) => (
                <option key={wh.id} value={wh.id}>
                  {wh.name}
                </option>
              ))}
            </select>

            {!section ? (
              <select
                aria-label={t('reports.selectType')}
                value={activeSection}
                onChange={(e) => setLocalType(e.target.value as ReportSection)}
                className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
              >
                <option value="inventory">{t('reports.inventorySummary')}</option>
                <option value="shipments">{t('reports.shipmentSummary')}</option>
                <option value="operations">{t('reports.movementTrendDays', { days: dateRange })}</option>
              </select>
            ) : null}

            <button
              type="button"
              disabled={activeRowCount === 0}
              onClick={handleExportCsv}
              className="cursor-pointer rounded-md bg-[var(--color-primary)] px-3.5 py-2 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t('reports.exportCsv')}
            </button>
          </div>
        }
      />

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label={t('reports.kpis.totalStockValue')}
          value={t('reports.unavailableDash')}
          hint={t('reports.kpis.totalStockValueHint')}
          icon={IndianRupee}
          tone="neutral"
        />
        <KpiCard
          label={t('reports.kpis.lowStockItems')}
          value={
            lowStockQuery.isLoading || lowStockQuery.error
              ? t('reports.unavailableDash')
              : formatNumber(lowStockQuery.data?.length ?? 0, i18n.language)
          }
          icon={AlertTriangle}
          tone="warning"
          isLoading={lowStockQuery.isLoading}
        />
        <KpiCard
          label={t('reports.kpis.expiringIn30')}
          value={
            batchesQuery.isLoading || batchesQuery.error
              ? t('reports.unavailableDash')
              : formatNumber(expiringIn30Count, i18n.language)
          }
          icon={Clock}
          tone="critical"
          isLoading={batchesQuery.isLoading}
        />
        <KpiCard
          label={t('reports.kpis.shipmentsInTransit')}
          value={
            shpCountsQuery.isLoading || shpCountsQuery.error
              ? t('reports.unavailableDash')
              : formatNumber(inTransitCount, i18n.language)
          }
          icon={Truck}
          tone="info"
          isLoading={shpCountsQuery.isLoading}
        />
      </div>

      {showEmptyInsights &&
      !(stockWhQuery.error && activeSection === 'inventory') &&
      !(shpCountsQuery.error && activeSection === 'shipments') &&
      !(trendQuery.error && activeSection === 'operations') ? (
        <InsightsEmptyState
          title={t('reports.emptyInsightsTitle')}
          ctaLabel={t('reports.goToStock')}
        />
      ) : activeSection === 'inventory' ? (
        <DataTable
          rows={filteredStockRows}
          columns={inventoryColumns}
          getRowId={(r) => r.warehouse_id}
          isLoading={stockWhQuery.isLoading}
          errorMessage={
            stockWhQuery.error ? t(mapAppError(stockWhQuery.error).messageKey) : undefined
          }
        />
      ) : activeSection === 'shipments' ? (
        <div className="space-y-6">
          <div className="h-72 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={shpCountsQuery.data ?? []}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="status" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <DataTable
            rows={shpCountsQuery.data ?? []}
            columns={shipmentColumns}
            getRowId={(r) => r.status}
            isLoading={shpCountsQuery.isLoading}
            errorMessage={
              shpCountsQuery.error ? t(mapAppError(shpCountsQuery.error).messageKey) : undefined
            }
          />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="h-72 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendQuery.data ?? []}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="bucket_date" />
                <YAxis />
                <Tooltip />
                <Area type="monotone" dataKey="receipts" stroke="#059669" fill="#05966933" />
                <Area type="monotone" dataKey="dispatches" stroke="#2563eb" fill="#2563eb33" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <DataTable
            rows={trendQuery.data ?? []}
            columns={operationsColumns}
            getRowId={(r) => r.bucket_date}
            isLoading={trendQuery.isLoading}
            errorMessage={
              trendQuery.error ? t(mapAppError(trendQuery.error).messageKey) : undefined
            }
          />
        </div>
      )}
    </div>
  );
}
