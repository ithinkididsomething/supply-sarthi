import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { LoadingState } from '@/components/feedback/StateViews';
import { WorkspaceLayout, useWorkspaceTab } from '@/components/layout/WorkspaceLayout';
import { QrGeneratorPanel } from '@/features/capture/QrGeneratorPanel';
import { QrPayloadReviewCard } from '@/features/capture/QrPayloadReviewCard';
import { DetectionsPage } from '@/features/inventory/DetectionsPage';
import { hasPermission } from '@/lib/permissions';

const CvCapturePage = lazy(() =>
  import('@/features/capture/CvCapturePage').then((m) => ({ default: m.CvCapturePage })),
);

export function ScanWorkspacePage() {
  const { t } = useTranslation();
  const { activeRole } = useAuth();
  const canGenerateQr = hasPermission(activeRole, 'qr:generate');

  const { activeTab, setActiveTab } = useWorkspaceTab('scan', [
    'scan',
    'qr',
    'detections',
  ]);

  const effectiveTab = activeTab === 'qr' && !canGenerateQr ? 'scan' : activeTab;

  return (
    <WorkspaceLayout
      title={t('ia.scan')}
      subtitle={t('ia.scanSubtitle')}
      tabs={[
        { id: 'scan', label: t('nav.cvCapture') },
        { id: 'qr', label: t('qr.generatorTab'), visible: canGenerateQr },
        { id: 'detections', label: t('nav.detections') },
      ]}
      activeTab={effectiveTab}
      onTabChange={setActiveTab}
    >
      {effectiveTab === 'scan' ? (
        <div className="space-y-6">
          <Suspense fallback={<LoadingState />}>
            <CvCapturePage />
          </Suspense>
          <QrPayloadReviewCard />
        </div>
      ) : effectiveTab === 'qr' && canGenerateQr ? (
        <QrGeneratorPanel />
      ) : (
        <DetectionsPage />
      )}
    </WorkspaceLayout>
  );
}
