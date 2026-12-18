import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, MapPin, Navigation, Play, Square, Truck, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { EmptyState, LoadingState } from '@/components/feedback/StateViews';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { PageHeader } from '@/components/navigation/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import {
  fetchShipments,
  shipmentKeys,
  transitionShipment,
} from '@/services/shipment.service';

export function DriverTripPage() {
  const { t } = useTranslation();
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const [trackingActive, setTrackingActive] = useState(true);

  const shipmentsQuery = useQuery({
    queryKey: shipmentKeys.list(orgId, 1, 'in_transit', ''),
    queryFn: () => fetchShipments({ orgId, page: 1, pageSize: 20 }),
    enabled: Boolean(orgId),
  });

  const activeShipment = (shipmentsQuery.data?.rows ?? []).find((s) =>
    ['assigned', 'dispatched', 'in_transit'].includes(s.shipment_status),
  );

  const transitionMut = useMutation({
    mutationFn: async (action: 'start' | 'deliver' | 'fail') => {
      if (!activeShipment) return;
      if (action === 'start') return transitionShipment('mark_in_transit', activeShipment.id);
      if (action === 'deliver') return transitionShipment('deliver_shipment', activeShipment.id);
      return transitionShipment('mark_delivery_failed', activeShipment.id);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: shipmentKeys.all });
      pushToast({ title: t('devUi.sampleToast'), variant: 'success' });
    },
  });

  if (shipmentsQuery.isLoading) {
    return <LoadingState />;
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader title={t('driver.title')} description={t('driver.description')} />

      <Card>
        <CardContent className="flex items-center justify-between gap-3 pt-4">
          <div className="flex items-center gap-2.5">
            <Navigation
              className={`h-5 w-5 ${trackingActive ? 'text-[var(--color-success)]' : 'text-[var(--color-text-subtle)]'}`}
              aria-hidden="true"
            />
            <span className="text-sm font-semibold text-[var(--color-text)]">
              {trackingActive ? t('driver.activeBanner') : t('driver.idleBanner')}
            </span>
          </div>
          <Button
            size="lg"
            variant={trackingActive ? 'secondary' : 'primary'}
            className="min-h-12"
            onClick={() => setTrackingActive((v) => !v)}
          >
            {trackingActive ? (
              <>
                <Square className="h-4 w-4" aria-hidden="true" />
                <span>{t('driver.stopTrip')}</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>{t('driver.startTrip')}</span>
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {!activeShipment ? (
        <EmptyState title={t('driver.noActiveShipment')} />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{activeShipment.shipment_number}</span>
            </CardTitle>
            <StatusBadge status="pending" label={activeShipment.shipment_status} />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3.5">
              <div className="text-xs font-medium text-[var(--color-text-subtle)] uppercase">
                {t('driver.nextStop')}
              </div>
              <div className="mt-1 flex items-start gap-2 text-sm font-medium text-[var(--color-text)]">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
                <span>{activeShipment.destination_address}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Button
                size="lg"
                variant="primary"
                className="min-h-12"
                isLoading={transitionMut.isPending}
                onClick={() => transitionMut.mutate('deliver')}
              >
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                <span>{t('driver.markDelivered')}</span>
              </Button>
              <Button
                size="lg"
                variant="destructive"
                className="min-h-12"
                isLoading={transitionMut.isPending}
                onClick={() => transitionMut.mutate('fail')}
              >
                <XCircle className="h-5 w-5" aria-hidden="true" />
                <span>{t('driver.markFailed')}</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
