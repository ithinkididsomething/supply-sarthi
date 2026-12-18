import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { LoadingState } from '@/components/feedback/StateViews';
import { WorkspaceLayout, useWorkspaceTab } from '@/components/layout/WorkspaceLayout';
import { AlertsPage } from '@/features/alerts/AlertsPage';
import { hasPermission } from '@/lib/permissions';

const ReportsPage = lazy(() =>
  import('@/features/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })),
);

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
        <Suspense fallback={<LoadingState />}>
          <ReportsPage />
        </Suspense>
      )}
    </WorkspaceLayout>
  );
}
