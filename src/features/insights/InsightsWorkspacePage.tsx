import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { WorkspaceLayout, useWorkspaceTab } from '@/components/layout/WorkspaceLayout';
import { AlertsPage } from '@/features/alerts/AlertsPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { hasPermission } from '@/lib/permissions';

export function InsightsWorkspacePage() {
  const { t } = useTranslation();
  const { activeRole } = useAuth();
  const canReports = hasPermission(activeRole, 'reports:read');
  const canAlerts = hasPermission(activeRole, 'alerts:read');
  const defaultTab = canReports ? 'inventory' : 'alerts';
  const { activeTab, setActiveTab } = useWorkspaceTab(defaultTab, [
    'inventory',
    'shipments',
    'operations',
    'alerts',
  ]);

  return (
    <WorkspaceLayout
      title={t('ia.insights')}
      subtitle={t('ia.insightsSubtitle')}
      tabs={[
        { id: 'inventory', label: t('insightsWorkspace.tabs.inventory'), visible: canReports },
        { id: 'shipments', label: t('insightsWorkspace.tabs.shipments'), visible: canReports },
        { id: 'operations', label: t('insightsWorkspace.tabs.operations'), visible: canReports },
        { id: 'alerts', label: t('insightsWorkspace.tabs.alerts'), visible: canAlerts },
      ]}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {activeTab === 'alerts' ? (
        <AlertsPage />
      ) : (
        <ReportsPage section={activeTab as 'inventory' | 'shipments' | 'operations'} />
      )}
    </WorkspaceLayout>
  );
}
