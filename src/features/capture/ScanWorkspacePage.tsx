import { lazy, Suspense, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { LoadingState } from '@/components/feedback/StateViews';
import { WorkspaceLayout, useWorkspaceTab } from '@/components/layout/WorkspaceLayout';
import { useToast } from '@/components/ui/Toast';
import { DetectHistoryPanel } from '@/features/capture/DetectHistoryPanel';
import { DeviceLinkCard } from '@/features/capture/DeviceLinkCard';
import { QrGeneratorPanel } from '@/features/capture/QrGeneratorPanel';
import { QrPayloadReviewCard } from '@/features/capture/QrPayloadReviewCard';
import { DetectionsPage } from '@/features/inventory/DetectionsPage';
import { useDeviceSyncRoom } from '@/hooks/useDeviceSyncRoom';
import { hasPermission } from '@/lib/permissions';
import { appendDetectHistory, type DetectHistoryEntry } from '@/lib/qr/detectHistory';
import { parseSupplySarthiQr } from '@/lib/qr/productQrSchema';

const CvCapturePage = lazy(() =>
  import('@/features/capture/CvCapturePage').then((m) => ({ default: m.CvCapturePage })),
);

export function ScanWorkspacePage() {
  const { t } = useTranslation();
  const { pushToast } = useToast();
  const { activeRole } = useAuth();
  const canGenerateQr = hasPermission(activeRole, 'qr:generate');

  const [selectedEntry, setSelectedEntry] = useState<DetectHistoryEntry | null>(null);
  const [autoAddSelected, setAutoAddSelected] = useState(false);

  const handleRemoteDetection = useCallback(
    (entry: DetectHistoryEntry) => {
      setSelectedEntry(entry);
      setAutoAddSelected(true);
      pushToast({
        variant: 'info',
        title: t('deviceLink.receivedToast', {
          label: entry.name || entry.sku || entry.barcode || entry.format,
        }),
      });
    },
    [t, pushToast],
  );

  const syncRoom = useDeviceSyncRoom(handleRemoteDetection);

  const handleQrPayloadDetected = useCallback(
    (raw: string, format: string) => {
      const parsed = parseSupplySarthiQr(raw);
      if (!parsed.ok) return;
      const saved = appendDetectHistory({
        raw,
        format,
        sku: parsed.payload.product.sku,
        name: parsed.payload.product.name,
        barcode: parsed.payload.product.barcode,
        batchNumber: parsed.payload.batch?.batch_number,
        source: 'local',
      });
      if (saved) {
        setSelectedEntry(saved);
        setAutoAddSelected(true);
        void syncRoom.broadcastDetection(saved);
      }
    },
    [syncRoom],
  );

  const handleSelectHistoryEntry = useCallback((entry: DetectHistoryEntry) => {
    setSelectedEntry(entry);
    setAutoAddSelected(false);
  }, []);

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
          <DeviceLinkCard
            syncCode={syncRoom.syncCode}
            status={syncRoom.status}
            onCreateRoom={syncRoom.createRoom}
            onJoinRoom={syncRoom.joinRoom}
            onLeaveRoom={syncRoom.leaveRoom}
          />
          <Suspense fallback={<LoadingState />}>
            <CvCapturePage onQrPayloadDetected={handleQrPayloadDetected} />
          </Suspense>
          <QrPayloadReviewCard
            key={selectedEntry?.id ?? 'default'}
            selectedEntry={selectedEntry}
            autoAddOnLoad={autoAddSelected}
            onBroadcastDetection={syncRoom.broadcastDetection}
          />
          <DetectHistoryPanel onSelectEntry={handleSelectHistoryEntry} />
        </div>
      ) : effectiveTab === 'qr' && canGenerateQr ? (
        <QrGeneratorPanel />
      ) : (
        <DetectionsPage />
      )}
    </WorkspaceLayout>
  );
}
