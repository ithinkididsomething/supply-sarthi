import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  isAlertNotificationsEnabled,
  notifyUnseenAlerts,
} from '@/lib/notifications/alertNotifier';
import { analyticsKeys, fetchAlertsFeed } from '@/services/analytics.service';

/**
 * Watches operational alerts (low stock, out of stock, expired/critical shelf life, failed deliveries)
 * and delivers native Android notifications via @capacitor/local-notifications (or Web Notification API).
 */
export function useAlertNotifications(orgId: string): void {
  const { t } = useTranslation();

  const alertsQuery = useQuery({
    queryKey: analyticsKeys.alerts(orgId),
    queryFn: () => fetchAlertsFeed(orgId),
    enabled: Boolean(orgId),
    refetchInterval: 60_000,
  });

  useEffect(() => {
    if (!orgId || !isAlertNotificationsEnabled()) return;
    const rows = alertsQuery.data ?? [];
    const urgent = rows
      .filter((r) => r.severity === 'critical' || r.severity === 'warning')
      .map((r) => {
        const typeKey = `alerts.types.${r.alert_type}`;
        const label = t(typeKey);
        return {
          key: `${r.alert_id}:${r.alert_type}`,
          title: label === typeKey ? 'Supply Sarthi Alert' : `Supply Sarthi · ${label}`,
          body: r.title,
        };
      });
    if (urgent.length > 0) {
      void notifyUnseenAlerts(urgent);
    }
  }, [alertsQuery.data, orgId, t]);
}
