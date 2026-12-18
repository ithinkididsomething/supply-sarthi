import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { WorkspaceLayout, useWorkspaceTab } from '@/components/layout/WorkspaceLayout';
import { AlertsPage } from '@/features/alerts/AlertsPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { hasPermission } from '@/lib/permissions';

export function InsightsWorkspacePage() {
  const { t } = useTranslation();
  const { activeRole } = useAuth();
  const canInventory =
    hasPermission(activeRole, 'reports:inventory') || hasPermission(activeRole, 'reports:all');
  const canShipments =
    hasPermission(activeRole, 'reports:logistics') || hasPermission(activeRole, 'reports:all');
  const canOperations = hasPermission(activeRole, 'reports:all');
  const canAlerts = hasPermission(activeRole, 'alerts:read');

  const defaultTab = canInventory
    ? 'inventory'
    : canShipments
      ? 'shipments'
      : canOperations
        ? 'operations'
        : 'alerts';

  const { activeTab, setActiveTab } = useWorkspaceTab(defaultTab, [
    'inventory',
    'shipments',
    'operations',
    'alerts',
  ]);

  const effectiveTab =
    (activeTab === 'inventory' && canInventory) ||
    (activeTab === 'shipments' && canShipments) ||
    (activeTab === 'operations' && canOperations) ||
    (activeTab === 'alerts' && canAlerts)
      ? activeTab
      : defaultTab;

  return (
    <WorkspaceLayout
      title={t('ia.insights')}
      subtitle={t('ia.insightsSubtitle')}
      tabs={[
        { id: 'inventory', label: t('insightsWorkspace.tabs.inventory'), visible: canInventory },
        { id: 'shipments', label: t('insightsWorkspace.tabs.shipments'), visible: canShipments },
        { id: 'operations', label: t('insightsWorkspace.tabs.operations'), visible: canOperations },
        { id: 'alerts', label: t('insightsWorkspace.tabs.alerts'), visible: canAlerts },
      ]}
      activeTab={effectiveTab}
      onTabChange={setActiveTab}
    >
      {effectiveTab === 'alerts' ? (
        <AlertsPage />
      ) : (
        <ReportsPage section={effectiveTab as 'inventory' | 'shipments' | 'operations'} />
      )}
    </WorkspaceLayout>
  );
}
