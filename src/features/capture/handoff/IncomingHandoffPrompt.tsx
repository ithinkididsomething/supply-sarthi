import { QrCode } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { Dialog } from '@/components/ui/Dialog';
import type { ScanHandoffRow } from './handoff.service';
import { useDeviceIdentity } from './useDeviceIdentity';
import { useScanHandoffListener } from './useScanHandoff';

export interface IncomingHandoffPromptProps {
  handoff: ScanHandoffRow | null;
  onAccept: (handoff: ScanHandoffRow) => void;
  onDismiss: () => void;
}

export function IncomingHandoffPrompt({
  handoff,
  onAccept,
  onDismiss,
}: IncomingHandoffPromptProps) {
  const { t } = useTranslation();

  return (
    <Dialog
      open={Boolean(handoff)}
      onClose={onDismiss}
      title={t('handoff.incomingTitle')}
      description={
        handoff
          ? t('handoff.incomingDescription', {
              barcode: handoff.barcode,
              format: handoff.format,
            })
          : undefined
      }
    >
      {handoff ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3">
            <QrCode className="h-6 w-6 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
            <div className="min-w-0">
              <div className="truncate font-mono text-sm font-semibold text-[var(--color-text)]">
                {handoff.barcode}
              </div>
              <div className="text-xs text-[var(--color-text-muted)]">{handoff.format}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onDismiss}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
            >
              {t('handoff.dismiss')}
            </button>
            <button
              type="button"
              onClick={() => onAccept(handoff)}
              className="rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-primary-foreground)] hover:bg-[var(--color-primary-hover)]"
            >
              {t('handoff.openForm')}
            </button>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}

/**
 * Mounted once inside AppLayoutShell so desktop receives handoffs on any page.
 */
export function IncomingHandoffHost() {
  const navigate = useNavigate();
  const { activeOrg, profile } = useAuth();
  const selfDevice = useDeviceIdentity();
  const { incomingHandoff, dismissIncoming } = useScanHandoffListener(
    activeOrg?.id ?? '',
    profile?.id ?? null,
    selfDevice.device_id,
  );

  return (
    <IncomingHandoffPrompt
      handoff={incomingHandoff}
      onDismiss={dismissIncoming}
      onAccept={(handoff) => {
        dismissIncoming();
        navigate(`/scan?handoff=${encodeURIComponent(handoff.id)}`);
      }}
    />
  );
}
