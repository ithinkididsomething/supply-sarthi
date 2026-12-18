import { Monitor, Smartphone, SplitSquareHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Sheet } from '@/components/ui/Dialog';
import type { DeviceInfo } from './handoff.service';

export type HandoffChoice =
  | { mode: 'local' }
  | { mode: 'remote'; targetDevice: DeviceInfo }
  | { mode: 'both'; targetDevice: DeviceInfo };

export interface HandoffChooserSheetProps {
  open: boolean;
  barcode: string;
  otherDevices: readonly DeviceInfo[];
  onClose: () => void;
  onSelect: (choice: HandoffChoice) => void;
}

export function HandoffChooserSheet({
  open,
  barcode,
  otherDevices,
  onClose,
  onSelect,
}: HandoffChooserSheetProps) {
  const { t } = useTranslation();
  const primaryRemote = otherDevices[0];

  return (
    <Sheet open={open} onClose={onClose} title={t('handoff.chooserTitle')} side="bottom">
      <div className="space-y-3">
        <p className="text-sm text-[var(--color-text-muted)]">
          {t('handoff.chooserSubtitle', { barcode })}
        </p>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => onSelect({ mode: 'local' })}
            className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-3 text-sm font-medium text-[var(--color-text)] hover:border-[var(--color-primary)] hover:bg-[var(--color-surface-muted)]"
          >
            <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('handoff.thisPhone')}</span>
          </button>

          {otherDevices.map((device) => (
            <button
              key={device.device_id}
              type="button"
              onClick={() => onSelect({ mode: 'remote', targetDevice: device })}
              className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--color-primary)] bg-[var(--color-primary)] px-4 py-3 text-sm font-medium text-[var(--color-primary-foreground)] hover:bg-[var(--color-primary-hover)]"
            >
              {device.type === 'phone' ? (
                <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Monitor className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{device.label}</span>
            </button>
          ))}

          {primaryRemote ? (
            <button
              type="button"
              onClick={() => onSelect({ mode: 'both', targetDevice: primaryRemote })}
              className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-muted)] px-4 py-3 text-sm font-medium text-[var(--color-text)] hover:border-[var(--color-primary)]"
            >
              <SplitSquareHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t('handoff.both')}</span>
            </button>
          ) : null}
        </div>
      </div>
    </Sheet>
  );
}
