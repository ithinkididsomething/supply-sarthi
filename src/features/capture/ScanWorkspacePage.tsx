import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadingState } from '@/components/feedback/StateViews';
import { WorkspaceLayout, useWorkspaceTab } from '@/components/layout/WorkspaceLayout';
import { DetectionsPage } from '@/features/inventory/DetectionsPage';

const CvCapturePage = lazy(() =>
  import('@/features/capture/CvCapturePage').then((m) => ({ default: m.CvCapturePage })),
);

export function ScanWorkspacePage() {
  const { t } = useTranslation();
  const { activeTab, setActiveTab } = useWorkspaceTab('scan', ['scan', 'detections']);

  return (
    <WorkspaceLayout
      title={t('ia.scan')}
      subtitle={t('ia.scanSubtitle')}
      tabs={[
        { id: 'scan', label: t('nav.cvCapture') },
        { id: 'detections', label: t('nav.detections') },
      ]}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {activeTab === 'scan' ? (
        <Suspense fallback={<LoadingState />}>
          <CvCapturePage />
        </Suspense>
      ) : (
        <DetectionsPage />
      )}
    </WorkspaceLayout>
  );
}
