import { ArrowUpRight, Clock, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import {
  clearDetectHistory,
  DETECT_HISTORY_EVENT,
  type DetectHistoryEntry,
  loadDetectHistory,
} from '@/lib/qr/detectHistory';

interface DetectHistoryPanelProps {
  onSelectEntry: (entry: DetectHistoryEntry) => void;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatMetaLine(parts: Array<string | undefined>): string {
  return parts.filter(Boolean).join(' · ');
}

export function DetectHistoryPanel({ onSelectEntry }: DetectHistoryPanelProps) {
  const { t } = useTranslation();
  const [entries, setEntries] = useState<DetectHistoryEntry[]>(() => loadDetectHistory());

  useEffect(() => {
    const sync = () => setEntries(loadDetectHistory());
    window.addEventListener(DETECT_HISTORY_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(DETECT_HISTORY_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const handleClear = () => {
    clearDetectHistory();
    setEntries([]);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
            <span>{t('detectHistory.title')}</span>
          </CardTitle>
          <CardDescription>{t('detectHistory.description')}</CardDescription>
        </div>
        {entries.length > 0 ? (
          <Button size="sm" variant="ghost" onClick={handleClear}>
            <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {t('detectHistory.clear')}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[var(--color-border)] p-4 text-center text-xs text-[var(--color-text-muted)]">
            {t('detectHistory.empty')}
          </p>
        ) : (
          <ul className="divide-y divide-[var(--color-border)] rounded-lg border border-[var(--color-border)]">
            {entries.map((entry) => {
              const title = entry.name || entry.sku || entry.barcode || entry.raw.slice(0, 32);
              const meta = formatMetaLine([
                entry.sku,
                entry.barcode,
                entry.batchNumber,
                formatTime(entry.detectedAt),
              ]);
              return (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-medium text-[var(--color-text)]">{title}</span>
                      <Badge variant={entry.source === 'linked' ? 'info' : 'neutral'}>
                        {t(`detectHistory.source.${entry.source}`)}
                      </Badge>
                      {entry.scenario ? (
                        <Badge
                          variant={
                            entry.scenario === 'new_product'
                              ? 'info'
                              : entry.scenario === 'known_product_new_batch'
                                ? 'warning'
                                : 'success'
                          }
                        >
                          {t(`qr.scenarios.${entry.scenario}`)}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="truncate font-mono text-xs text-[var(--color-text-muted)]">
                      {meta}
                    </div>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => onSelectEntry(entry)}>
                    {t('detectHistory.open')}
                    <ArrowUpRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
