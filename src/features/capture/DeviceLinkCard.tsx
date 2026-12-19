import { Check, ChevronDown, ChevronUp, Copy, Link2, Unlink } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { normalizeSyncCode, type SyncRoomStatus } from '@/hooks/useDeviceSyncRoom';

interface DeviceLinkCardProps {
  syncCode: string;
  status: SyncRoomStatus;
  onCreateRoom: () => string;
  onJoinRoom: (code: string) => string;
  onLeaveRoom: () => void;
}

export function DeviceLinkCard({
  syncCode,
  status,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
}: DeviceLinkCardProps) {
  const { t } = useTranslation();
  const { pushToast } = useToast();
  const [expanded, setExpanded] = useState(false);
  const [joinInput, setJoinInput] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!syncCode) return;
    try {
      await navigator.clipboard.writeText(syncCode);
      setCopied(true);
      pushToast({ variant: 'success', title: t('deviceLink.copiedToast', { code: syncCode }) });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      pushToast({ variant: 'info', title: syncCode });
    }
  };

  const handleJoin = () => {
    const joined = onJoinRoom(joinInput);
    if (joined) {
      setJoinInput('');
      pushToast({ variant: 'success', title: t('deviceLink.linkedToast', { code: joined }) });
    }
  };

  const handleCreate = () => {
    const created = onCreateRoom();
    pushToast({ variant: 'success', title: t('deviceLink.createdToast', { code: created }) });
  };

  const statusVariant =
    status === 'connected' ? 'success' : status === 'connecting' ? 'warning' : 'neutral';

  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-[var(--color-surface-muted)]/60"
      >
        <div className="flex min-w-0 items-center gap-2">
          <Link2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
          <span className="text-xs font-semibold text-[var(--color-text)]">
            {t('deviceLink.title')}
          </span>
          <Badge variant={statusVariant}>{t(`deviceLink.status.${status}`)}</Badge>
          {syncCode ? (
            <span className="truncate font-mono text-xs font-bold tracking-wider text-[var(--color-primary)]">
              {syncCode}
            </span>
          ) : null}
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 text-xs text-[var(--color-text-muted)]">
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </span>
      </button>

      {expanded ? (
        <div className="space-y-2.5 border-t border-[var(--color-border)] px-3 py-2.5">
          <p className="text-xs text-[var(--color-text-muted)]">{t('deviceLink.description')}</p>
          {syncCode ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)]/60 px-3 py-2">
              <div>
                <div className="text-[11px] font-medium text-[var(--color-text-muted)]">
                  {t('deviceLink.activeCodeLabel')}
                </div>
                <div className="font-mono text-base font-bold tracking-widest text-[var(--color-text)]">
                  {syncCode}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="secondary" onClick={handleCopy}>
                  {copied ? (
                    <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {copied ? t('deviceLink.copied') : t('deviceLink.copyCode')}
                </Button>
                <Button size="sm" variant="ghost" onClick={onLeaveRoom}>
                  <Unlink className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  {t('deviceLink.disconnect')}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Button size="sm" onClick={handleCreate}>
                {t('deviceLink.generateCode')}
              </Button>
              <div className="flex flex-1 items-center gap-2">
                <input
                  type="text"
                  value={joinInput}
                  onChange={(e) => setJoinInput(normalizeSyncCode(e.target.value))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleJoin();
                  }}
                  placeholder={t('deviceLink.enterCodePlaceholder')}
                  aria-label={t('deviceLink.enterCodePlaceholder')}
                  className="h-8 min-w-0 flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 font-mono text-xs uppercase tracking-wider text-[var(--color-text)]"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!joinInput.trim()}
                  onClick={handleJoin}
                >
                  {t('deviceLink.linkAction')}
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </Card>
  );
}
