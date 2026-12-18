import { useTranslation } from 'react-i18next';
import type { ScannerDebugStats } from './scanner/types';

export interface ScannerDebugPanelProps {
  stats: ScannerDebugStats;
}

function formatPair(label: string, value: string | number): string {
  return `${label}: ${value}`;
}

export function ScannerDebugPanel({ stats }: ScannerDebugPanelProps) {
  const { t } = useTranslation();
  return (
    <div
      data-testid="cv-scanner-debug"
      className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-2.5 font-mono text-xs text-[var(--color-text-muted)]"
    >
      <p className="font-semibold text-[var(--color-text)]">{t('cvCapture.debugTitle')}</p>
      <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
        <span>{formatPair(t('cvCapture.debugRes'), stats.resolution)}</span>
        <span>{formatPair(t('cvCapture.debugFps'), stats.fps)}</span>
        <span>{formatPair(t('cvCapture.debugEngine'), stats.engine)}</span>
        <span>{formatPair(t('cvCapture.debugFormat'), stats.format)}</span>
        <span>{formatPair(t('cvCapture.debugDecodeMs'), stats.decodeMs)}</span>
        <span>{formatPair(t('cvCapture.debugStage'), stats.stage)}</span>
        <span>{formatPair(t('cvCapture.debugMode'), stats.mode)}</span>
      </div>
    </div>
  );
}
