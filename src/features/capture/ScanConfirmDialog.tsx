import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/Toast';
import type { AutoAddQrResult } from '@/lib/qr/autoAddQrProduct';
import {
  DETECT_HISTORY_EVENT,
  type DetectHistoryEntry,
  loadDetectHistory,
  removeDetectHistoryEntry,
} from '@/lib/qr/detectHistory';
import { analyticsKeys } from '@/services/analytics.service';
import { deleteProductBySku, inventoryKeys } from '@/services/inventory.service';

interface ScanConfirmDialogProps {
  open: boolean;
  result: AutoAddQrResult | null;
  onClose: () => void;
}

function formatMeta(parts: Array<string | undefined>): string {
  return parts.filter(Boolean).join(' · ');
}

export function ScanConfirmDialog({ open, result, onClose }: ScanConfirmDialogProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id ?? '';

  const [history, setHistory] = useState<DetectHistoryEntry[]>(() => loadDetectHistory());
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setHistory(loadDetectHistory());
    window.addEventListener(DETECT_HISTORY_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(DETECT_HISTORY_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const handleDelete = async (entry: DetectHistoryEntry) => {
    setDeletingId(entry.id);
    try {
      if (orgId && entry.sku) {
        await deleteProductBySku(orgId, entry.sku);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: inventoryKeys.all }),
          queryClient.invalidateQueries({ queryKey: analyticsKeys.all }),
        ]);
      }
      removeDetectHistoryEntry(entry.id);
      setHistory(loadDetectHistory());
      pushToast({
        variant: 'info',
        title: t('scanConfirm.deletedToast', { label: entry.sku || entry.name || entry.format }),
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: err instanceof Error ? err.message : t('errors.generic'),
      });
    } finally {
      setDeletingId(null);
    }
  };

  const title =
    result && result.status !== 'invalid'
      ? t(`scanConfirm.title.${result.status}`)
      : t('scanConfirm.title.default');

  return (
    <Dialog open={open} onClose={onClose} title={title} description={t('scanConfirm.description')}>
      <div className="space-y-4 text-sm">
        {result && result.status !== 'invalid' ? (
          <div className="space-y-2 rounded-lg border border-[var(--color-success-border)] bg-[var(--color-success-bg)]/50 p-3">
            <div className="flex items-center gap-2 font-semibold text-[var(--color-text)]">
              <CheckCircle2 className="h-4 w-4 text-[var(--color-success)]" aria-hidden="true" />
              <span>{result.name}</span>
            </div>
            <div className="grid gap-1 text-xs text-[var(--color-text-muted)] sm:grid-cols-2">
              <div>{formatMeta([t('inventory.sku'), result.sku])}</div>
              {result.batchNumber ? (
                <div>{formatMeta([t('inventory.batchNumber'), result.batchNumber])}</div>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
              {t('scanConfirm.last25Title')}
            </h4>
            <Badge variant="neutral">{String(history.length)}</Badge>
          </div>

          <ul className="max-h-60 divide-y divide-[var(--color-border)] overflow-y-auto rounded-lg border border-[var(--color-border)]">
            {history.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-[var(--color-text)]">
                    {entry.name || entry.sku || entry.barcode || entry.raw.slice(0, 28)}
                  </div>
                  <div className="truncate font-mono text-[11px] text-[var(--color-text-muted)]">
                    {formatMeta([entry.sku, entry.batchNumber, entry.barcode])}
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={deletingId === entry.id}
                  aria-label={t('scanConfirm.deleteEntry')}
                  onClick={() => void handleDelete(entry)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-[var(--color-critical)]" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex justify-end">
          <Button type="button" size="sm" onClick={onClose}>
            {t('actions.close')}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
