import { Check, Copy, Link2, Unlink } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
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
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Link2 className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
            <span>{t('deviceLink.title')}</span>
          </CardTitle>
          <CardDescription>{t('deviceLink.description')}</CardDescription>
        </div>
        <Badge variant={statusVariant}>{t(`deviceLink.status.${status}`)}</Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        {syncCode ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)]/60 p-3">
            <div>
              <div className="text-xs font-medium text-[var(--color-text-muted)]">
                {t('deviceLink.activeCodeLabel')}
              </div>
              <div className="font-mono text-xl font-bold tracking-widest text-[var(--color-text)]">
                {syncCode}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={handleCopy}>
                {copied ? (
                  <Check className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                )}
                {copied ? t('deviceLink.copied') : t('deviceLink.copyCode')}
              </Button>
              <Button size="sm" variant="ghost" onClick={onLeaveRoom}>
                <Unlink className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {t('deviceLink.disconnect')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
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
                className="h-9 min-w-0 flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 font-mono text-sm uppercase tracking-wider text-[var(--color-text)]"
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
      </CardContent>
    </Card>
  );
}
