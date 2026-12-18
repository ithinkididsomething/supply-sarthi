import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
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
import { PageHeader } from '@/components/navigation/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { mapAppError } from '@/lib/errors';
import { buildCsvContent, formatNumber } from '@/lib/utils/formatters';
import {
  analyticsKeys,
  fetchMovementTrend,
  fetchShipmentStatusCounts,
  fetchStockByWarehouse,
  type MovementTrendItem,
  type ShipmentStatusCountItem,
  type StockByWarehouseItem,
} from '@/services/analytics.service';

export type ReportSection = 'inventory' | 'shipments' | 'operations';

export function ReportsPage({ section }: { section?: ReportSection }) {
  const { t, i18n } = useTranslation();
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const [localType, setLocalType] = useState<ReportSection>('inventory');
  const activeSection = section ?? localType;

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
    queryKey: analyticsKeys.trend(orgId, 14),
    queryFn: () => fetchMovementTrend(orgId, 14),
    enabled: Boolean(orgId) && activeSection === 'operations',
  });

  const handleExportCsv = () => {
    let csv = '';
    if (activeSection === 'inventory') {
      const rows = (stockWhQuery.data ?? []).map((r) => [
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
        ? t('dashboard.movementTrend')
        : t('reports.inventorySummary');

  return (
    <div className="space-y-6">
      <PageHeader
        title={headerTitle}
        description={t('reports.description')}
        actions={
          <div className="flex gap-2">
            {!section ? (
              <select
                aria-label={t('reports.selectType')}
                value={activeSection}
                onChange={(e) => setLocalType(e.target.value as ReportSection)}
                className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
              >
                <option value="inventory">{t('reports.inventorySummary')}</option>
                <option value="shipments">{t('reports.shipmentSummary')}</option>
                <option value="operations">{t('dashboard.movementTrend')}</option>
              </select>
            ) : null}
            <button
              type="button"
              onClick={handleExportCsv}
              className="rounded-md bg-[var(--color-primary)] px-3.5 py-2 text-sm font-medium text-white"
            >
              {t('reports.exportCsv')}
            </button>
          </div>
        }
      />

      {activeSection === 'inventory' ? (
        <DataTable
          rows={stockWhQuery.data ?? []}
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
