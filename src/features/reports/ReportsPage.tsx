import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '@/app/AuthProvider';
import { PageHeader } from '@/components/navigation/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { mapAppError } from '@/lib/errors';
import { buildCsvContent, formatNumber } from '@/lib/utils/formatters';
import {
  analyticsKeys,
  fetchShipmentStatusCounts,
  fetchStockByWarehouse,
  type StockByWarehouseItem,
} from '@/services/analytics.service';

export function ReportsPage() {
  const { t, i18n } = useTranslation();
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const [reportType, setReportType] = useState<'inventory' | 'shipments'>('inventory');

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

  const handleExportCsv = () => {
    const rows = (stockWhQuery.data ?? []).map((r) => [
      r.warehouse_name,
      r.total_on_hand,
      r.total_available,
    ]);
    const csv = buildCsvContent(['Warehouse', 'On Hand', 'Available'], rows, 500);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'supply-sarthi-report.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const columns: DataTableColumn<StockByWarehouseItem>[] = [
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

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('reports.title')}
        description={t('reports.description')}
        actions={
          <div className="flex gap-2">
            <select
              aria-label={t('reports.selectType')}
              value={reportType}
              onChange={(e) => setReportType(e.target.value as 'inventory' | 'shipments')}
              className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
            >
              <option value="inventory">{t('reports.inventorySummary')}</option>
              <option value="shipments">{t('reports.shipmentSummary')}</option>
            </select>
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

      {reportType === 'inventory' ? (
        <DataTable
          rows={stockWhQuery.data ?? []}
          columns={columns}
          getRowId={(r) => r.warehouse_id}
          isLoading={stockWhQuery.isLoading}
          errorMessage={
            stockWhQuery.error ? t(mapAppError(stockWhQuery.error).messageKey) : undefined
          }
        />
      ) : (
        <div className="h-72 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={shpCountsQuery.data ?? []}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="status" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="count" fill="#0f2744" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
