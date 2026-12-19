import { useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { LoadingState } from '@/components/feedback/StateViews';
import { WorkspaceLayout, useWorkspaceTab } from '@/components/layout/WorkspaceLayout';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/Toast';
import { DetectHistoryPanel } from '@/features/capture/DetectHistoryPanel';
import { DeviceLinkCard } from '@/features/capture/DeviceLinkCard';
import { QrGeneratorPanel } from '@/features/capture/QrGeneratorPanel';
import { RecentScansCorrectionsPanel } from '@/features/capture/RecentScansCorrectionsPanel';
import { ScanConfirmDialog } from '@/features/capture/ScanConfirmDialog';
import { DetectionsPage } from '@/features/inventory/DetectionsPage';
import { useDeviceSyncRoom } from '@/hooks/useDeviceSyncRoom';
import { hasPermission } from '@/lib/permissions';
import { autoAddQrPayload, type AutoAddQrResult } from '@/lib/qr/autoAddQrProduct';
import { appendDetectHistory, type DetectHistoryEntry } from '@/lib/qr/detectHistory';
import { parseSupplySarthiQr } from '@/lib/qr/productQrSchema';
import { analyticsKeys } from '@/services/analytics.service';
import { inventoryKeys } from '@/services/inventory.service';

const CvCapturePage = lazy(() =>
  import('@/features/capture/CvCapturePage').then((m) => ({ default: m.CvCapturePage })),
);

export function ScanWorkspacePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const { activeOrg, activeRole } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const canGenerateQr = hasPermission(activeRole, 'qr:generate');
  const [confirmResult, setConfirmResult] = useState<AutoAddQrResult | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingRemoteEntry, setPendingRemoteEntry] = useState<DetectHistoryEntry | null>(null);

  const processQrAndAutoAdd = useCallback(
    async (raw: string, openPopup = false) => {
      if (!orgId) return;
      try {
        const res = await autoAddQrPayload(orgId, raw);
        if (res.status === 'product_created') {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: inventoryKeys.all }),
            queryClient.invalidateQueries({ queryKey: analyticsKeys.all }),
          ]);
          pushToast({
            variant: 'success',
            title: t('qr.productAdded', { name: res.name, sku: res.sku }),
          });
        } else if (res.status === 'batch_created') {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: inventoryKeys.all }),
            queryClient.invalidateQueries({ queryKey: analyticsKeys.all }),
          ]);
          pushToast({
            variant: 'success',
            title: t('qr.batchAdded', { batch: res.batchNumber }),
          });
        }
        if (openPopup && res.status !== 'invalid') {
          setConfirmResult(res);
          setConfirmOpen(true);
        }
      } catch (err) {
        pushToast({
          variant: 'error',
          title: err instanceof Error ? err.message : t('errors.generic'),
        });
      }
    },
    [orgId, pushToast, queryClient, t],
  );

  const handleRemoteDetection = useCallback(
    (entry: DetectHistoryEntry) => {
      pushToast({
        variant: 'info',
        title: t('deviceLink.receivedToast', {
          label: entry.name || entry.sku || entry.barcode || entry.format,
        }),
      });
      // Require explicit user confirmation before writing remote broadcast payloads to the org catalog
      setPendingRemoteEntry(entry);
    },
    [pushToast, t],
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
        void syncRoom.broadcastDetection(saved);
      }
      void processQrAndAutoAdd(raw, true);
    },
    [processQrAndAutoAdd, syncRoom],
  );

  const handleSelectHistoryEntry = useCallback(
    (entry: DetectHistoryEntry) => {
      void processQrAndAutoAdd(entry.raw).then(() => {
        if (entry.sku) {
          navigate(`/stock?tab=items&search=${encodeURIComponent(entry.sku)}`);
        }
      });
    },
    [navigate, processQrAndAutoAdd],
  );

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
        </div>
      ) : effectiveTab === 'qr' && canGenerateQr ? (
        <QrGeneratorPanel />
      ) : (
        <div className="space-y-6">
          <RecentScansCorrectionsPanel />
          <DetectHistoryPanel onSelectEntry={handleSelectHistoryEntry} />
          <DetectionsPage />
        </div>
      )}
      <ScanConfirmDialog
        open={confirmOpen}
        result={confirmResult}
        onClose={() => setConfirmOpen(false)}
      />
      <Dialog
        open={Boolean(pendingRemoteEntry)}
        onClose={() => setPendingRemoteEntry(null)}
        title={t('remoteQrPrompt.title')}
        description={t('remoteQrPrompt.description', {
          name: pendingRemoteEntry?.name || pendingRemoteEntry?.barcode || pendingRemoteEntry?.format || '',
          sku: pendingRemoteEntry?.sku || '-',
        })}
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" size="sm" onClick={() => setPendingRemoteEntry(null)}>
            {t('actions.cancel')}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              const target = pendingRemoteEntry;
              setPendingRemoteEntry(null);
              if (target) {
                void processQrAndAutoAdd(target.raw, true);
              }
            }}
          >
            {t('remoteQrPrompt.importAction')}
          </Button>
        </div>
      </Dialog>
    </WorkspaceLayout>
  );
}
