import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Copy,
  Link2,
  MapPin,
  MessageCircle,
  RefreshCw,
  Share2,
  StopCircle,
  XCircle,
} from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleMarker, Polyline, Popup } from 'react-leaflet';
import { StatusBadge, type SemanticStatus } from '@/components/feedback/StatusBadge';
import { BaseMap } from '@/components/maps/BaseMap';
import { DestinationMarker } from '@/components/maps/MapLayers';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { isDemoSessionActive } from '@/lib/demo/hackathonData';
import { supabase } from '@/lib/supabase/client';
import {
  buildWhatsAppShareUrl,
  checkinKeys,
  classifyCheckinFreshness,
  createDeliveryCheckinLink,
  endActiveCheckinSession,
  fetchDeliveryCheckinState,
  revokeDeliveryCheckinLink,
  type CheckinFreshness,
} from '@/services/deliveryCheckin.service';

interface DeliveryLocationSharingPanelProps {
  orgId: string;
  shipmentId: string;
  shipmentNumber: string;
  destinationAddress: string;
  destinationLat: number | null;
  destinationLng: number | null;
  canManage: boolean;
}

const FRESHNESS_VARIANT: Record<CheckinFreshness, SemanticStatus> = {
  live: 'healthy',
  delayed: 'pending',
  stale: 'critical',
  sharing_stopped: 'inactive',
  expired: 'inactive',
  revoked: 'critical',
  completed: 'healthy',
};

export function DeliveryLocationSharingPanel({
  orgId,
  shipmentId,
  shipmentNumber,
  destinationAddress,
  destinationLat,
  destinationLng,
  canManage,
}: DeliveryLocationSharingPanelProps) {
  const { t } = useTranslation();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const channelId = useId().replace(/:/g, '');

  const [generatedShareUrl, setGeneratedShareUrl] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const query = useQuery({
    queryKey: checkinKeys.shipment(shipmentId),
    queryFn: () => fetchDeliveryCheckinState(shipmentId),
    enabled: Boolean(shipmentId && !isDemoSessionActive()),
  });

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  // Realtime updates for latest driver GPS coordinates & session status
  useEffect(() => {
    if (!shipmentId || isDemoSessionActive()) return;
    const channel = supabase
      .channel(`checkin-${shipmentId}-${channelId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'delivery_latest_locations',
          filter: `shipment_id=eq.${shipmentId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: checkinKeys.shipment(shipmentId) });
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'delivery_location_sessions',
          filter: `shipment_id=eq.${shipmentId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: checkinKeys.shipment(shipmentId) });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [shipmentId, channelId, queryClient]);

  const generateMutation = useMutation({
    mutationFn: () => createDeliveryCheckinLink({ orgId, shipmentId }),
    onSuccess: ({ shareUrl }) => {
      setGeneratedShareUrl(shareUrl);
      pushToast({ variant: 'success', title: t('deliveryCheckin.linkGenerated') });
      void queryClient.invalidateQueries({ queryKey: checkinKeys.shipment(shipmentId) });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: err instanceof Error ? err.message : t('deliveryCheckin.actionError'),
      });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (linkId: string) => revokeDeliveryCheckinLink(linkId),
    onSuccess: () => {
      setGeneratedShareUrl(null);
      pushToast({ variant: 'success', title: t('deliveryCheckin.linkRevoked') });
      void queryClient.invalidateQueries({ queryKey: checkinKeys.shipment(shipmentId) });
    },
  });

  const stopSessionMutation = useMutation({
    mutationFn: (sessionId: string) => endActiveCheckinSession(sessionId),
    onSuccess: () => {
      pushToast({ variant: 'success', title: t('deliveryCheckin.sessionEnded') });
      void queryClient.invalidateQueries({ queryKey: checkinKeys.shipment(shipmentId) });
    },
  });

  const link = query.data?.link ?? null;
  const session = query.data?.session ?? null;
  const latest = query.data?.latest ?? null;
  const history = query.data?.history ?? [];

  const freshness = classifyCheckinFreshness({
    session,
    latestReceivedAt: latest?.received_at ?? null,
    nowMs,
  });

  const handleCopy = async () => {
    if (!generatedShareUrl) return;
    try {
      await navigator.clipboard.writeText(generatedShareUrl);
      pushToast({ variant: 'success', title: t('deliveryCheckin.linkCopied') });
    } catch {
      pushToast({ variant: 'info', title: generatedShareUrl });
    }
  };

  const handleNativeShare = async () => {
    if (!generatedShareUrl || typeof navigator.share !== 'function') return;
    try {
      await navigator.share({
        title: shipmentNumber,
        text: t('deliveryCheckin.shareMessage', { ref: shipmentNumber }),
        url: generatedShareUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const polylinePositions = history.map((pt) => [pt.latitude, pt.longitude] as [number, number]);
  const mapCenter: [number, number] = latest
    ? [latest.latitude, latest.longitude]
    : destinationLat !== null && destinationLng !== null
      ? [destinationLat, destinationLng]
      : [20.5937, 78.9629];

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
          <CardTitle>{t('deliveryCheckin.title')}</CardTitle>
        </div>
        {session ? (
          <StatusBadge
            status={FRESHNESS_VARIANT[freshness]}
            label={t(`deliveryCheckin.freshness.${freshness}`)}
          />
        ) : null}
      </CardHeader>

      <CardContent className="space-y-4">
        <p className="text-xs text-[var(--color-text-muted)]">{t('deliveryCheckin.subtitle')}</p>

        {isDemoSessionActive() ? (
          <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)]/60 p-3 text-xs text-[var(--color-text-muted)]">
            {t('deliveryCheckin.demoHint')}
          </div>
        ) : (
          <>
            {canManage ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={() => generateMutation.mutate()}
                  disabled={generateMutation.isPending}
                >
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  {link?.status === 'active'
                    ? t('deliveryCheckin.regenerateLink')
                    : t('deliveryCheckin.generateLink')}
                </Button>

                {link?.status === 'active' ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => revokeMutation.mutate(link.id)}
                    disabled={revokeMutation.isPending}
                  >
                    <XCircle className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    {t('deliveryCheckin.revokeLink')}
                  </Button>
                ) : null}

                {session?.status === 'active' ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => stopSessionMutation.mutate(session.id)}
                    disabled={stopSessionMutation.isPending}
                  >
                    <StopCircle className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    {t('deliveryCheckin.endSession')}
                  </Button>
                ) : null}
              </div>
            ) : null}

            {generatedShareUrl ? (
              <div className="space-y-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)]/60 p-3">
                <div className="text-xs font-semibold text-[var(--color-text)]">
                  {t('deliveryCheckin.oneTimeLinkNote')}
                </div>
                <div className="break-all rounded bg-[var(--color-surface)] p-2 font-mono text-xs text-[var(--color-text)]">
                  {generatedShareUrl}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onClick={() => void handleCopy()}>
                    <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    {t('deliveryCheckin.copyLink')}
                  </Button>
                  <a
                    href={buildWhatsAppShareUrl(shipmentNumber, generatedShareUrl)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 items-center rounded-md bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    {t('deliveryCheckin.shareWhatsApp')}
                  </a>
                  {typeof navigator.share === 'function' ? (
                    <Button size="sm" variant="ghost" onClick={() => void handleNativeShare()}>
                      <Share2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      {t('deliveryCheckin.nativeShare')}
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {link ? (
              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <div className="rounded-md border border-[var(--color-border)] p-2">
                  <div className="text-[var(--color-text-muted)]">{t('deliveryCheckin.linkStatus')}</div>
                  <div className="font-semibold capitalize">{link.status}</div>
                </div>
                <div className="rounded-md border border-[var(--color-border)] p-2">
                  <div className="text-[var(--color-text-muted)]">{t('deliveryCheckin.sessionStatus')}</div>
                  <div className="font-semibold capitalize">{session?.status ?? t('deliveryCheckin.notStarted')}</div>
                </div>
                <div className="rounded-md border border-[var(--color-border)] p-2">
                  <div className="text-[var(--color-text-muted)]">{t('deliveryCheckin.lastUpdate')}</div>
                  <div className="font-semibold">
                    {latest ? new Date(latest.received_at).toLocaleTimeString() : '—'}
                  </div>
                </div>
                <div className="rounded-md border border-[var(--color-border)] p-2">
                  <div className="text-[var(--color-text-muted)]">{t('deliveryCheckin.accuracy')}</div>
                  <div className="font-semibold">
                    {latest?.accuracy !== null && latest?.accuracy !== undefined
                      ? `±${Math.round(latest.accuracy)} m`
                      : '—'}
                  </div>
                </div>
              </div>
            ) : null}

            {latest || (destinationLat !== null && destinationLng !== null) ? (
              <div className="overflow-hidden rounded-lg border border-[var(--color-border)]" style={{ height: 280 }}>
                <BaseMap center={mapCenter} zoom={latest ? 11 : 6}>
                  {destinationLat !== null && destinationLng !== null ? (
                    <DestinationMarker
                      latitude={destinationLat}
                      longitude={destinationLng}
                      label={destinationAddress}
                    />
                  ) : null}
                  {polylinePositions.length > 1 ? (
                    <Polyline
                      positions={polylinePositions}
                      pathOptions={{ color: '#2563eb', weight: 3, dashArray: '6 6' }}
                    />
                  ) : null}
                  {latest ? (
                    <CircleMarker
                      center={[latest.latitude, latest.longitude]}
                      radius={9}
                      pathOptions={{
                        color: freshness === 'live' ? '#16a34a' : '#d97706',
                        fillColor: freshness === 'live' ? '#22c55e' : '#f59e0b',
                        fillOpacity: 0.9,
                        weight: 2,
                      }}
                    >
                      <Popup>
                        <div className="space-y-1 text-xs">
                          <div className="font-semibold">{shipmentNumber}</div>
                          <div>{t(`deliveryCheckin.freshness.${freshness}`)}</div>
                          <div>{new Date(latest.received_at).toLocaleString()}</div>
                        </div>
                      </Popup>
                    </CircleMarker>
                  ) : null}
                </BaseMap>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-md border border-dashed border-[var(--color-border)] p-4 text-xs text-[var(--color-text-muted)]">
                <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t('deliveryCheckin.noLocationYet')}</span>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
