import { useQuery } from '@tanstack/react-query';
import { Bell, BellRing } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { PageHeader } from '@/components/navigation/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { mapAppError } from '@/lib/errors';
import {
  clearNotifiedAlertsCache,
  dispatchAlertNotification,
  isAlertNotificationsEnabled,
  notifyUnseenAlerts,
  requestAlertNotificationPermission,
} from '@/lib/notifications/alertNotifier';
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
  const { pushToast } = useToast();
  const orgId = activeOrg?.id ?? '';
  const [notifEnabled, setNotifEnabled] = useState(() => isAlertNotificationsEnabled());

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

  const handleEnableNotifications = async () => {
    const granted = await requestAlertNotificationPermission();
    setNotifEnabled(granted);
    if (granted) {
      clearNotifiedAlertsCache();
      pushToast({ variant: 'success', title: t('alerts.notifEnabledToast') });
      const sample = (query.data ?? []).slice(0, 2).map((r) => ({
        key: `${r.alert_id}:${r.alert_type}`,
        title: `Supply Sarthi · ${formatAlertType(r.alert_type)}`,
        body: r.title,
      }));
      if (sample.length > 0) {
        void notifyUnseenAlerts(sample);
      }
    } else {
      pushToast({ variant: 'warning', title: t('alerts.notifDeniedToast') });
    }
  };

  const handleSendTest = async () => {
    const ok = await dispatchAlertNotification({
      key: `test-${Date.now()}`,
      title: t('alerts.testNotifTitle'),
      body: t('alerts.testNotifBody'),
    });
    pushToast({
      variant: ok ? 'success' : 'warning',
      title: ok ? t('alerts.testNotifSent') : t('alerts.notifDeniedToast'),
    });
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
      <PageHeader
        title={t('alerts.title')}
        description={t('alerts.description')}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant={notifEnabled ? 'secondary' : 'primary'} onClick={() => void handleEnableNotifications()}>
              {notifEnabled ? (
                <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {notifEnabled ? t('alerts.notifActive') : t('alerts.enableNotif')}
            </Button>
            {notifEnabled ? (
              <Button type="button" size="sm" variant="secondary" onClick={() => void handleSendTest()}>
                {t('alerts.sendTest')}
              </Button>
            ) : null}
          </div>
        }
      />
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
