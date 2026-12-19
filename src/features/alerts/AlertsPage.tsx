import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { PageHeader } from '@/components/navigation/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { mapAppError } from '@/lib/errors';
import { formatDateTime } from '@/lib/utils/formatters';
import { type AlertFeedItem, analyticsKeys, fetchAlertsFeed } from '@/services/analytics.service';

function humanizeCode(value: string): string {
  return value
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function AlertsPage() {
  const { t, i18n } = useTranslation();
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id ?? '';

  const query = useQuery({
    queryKey: analyticsKeys.alerts(orgId),
    queryFn: () => fetchAlertsFeed(orgId),
    enabled: Boolean(orgId),
  });

  const formatAlertType = (type: string): string => {
    const key = `alerts.types.${type}`;
    const translated = t(key);
    return translated === key ? humanizeCode(type) : translated;
  };

  const formatSeverity = (severity: string): string => {
    const key = `alerts.severities.${severity}`;
    const translated = t(key);
    return translated === key ? humanizeCode(severity) : translated;
  };

  const columns: DataTableColumn<AlertFeedItem>[] = [
    {
      key: 'severity',
      header: t('alerts.severity'),
      render: (r) => (
        <StatusBadge
          status={r.severity === 'critical' ? 'critical' : r.severity === 'info' ? 'healthy' : 'pending'}
          label={formatSeverity(r.severity)}
        />
      ),
    },
    { key: 'type', header: t('alerts.type'), render: (r) => formatAlertType(r.alert_type) },
    { key: 'title', header: t('alerts.detail'), render: (r) => r.title },
    {
      key: 'created',
      header: t('inventory.timestamp'),
      render: (r) => formatDateTime(r.created_at, i18n.language),
    },
  ];

  return (
    <div>
      <PageHeader title={t('alerts.title')} description={t('alerts.description')} />
      <DataTable
        rows={query.data ?? []}
        columns={columns}
        getRowId={(r) => r.alert_id}
        isLoading={query.isLoading}
        errorMessage={query.error ? t(mapAppError(query.error).messageKey) : undefined}
        onRetry={() => void query.refetch()}
      />
    </div>
  );
}
