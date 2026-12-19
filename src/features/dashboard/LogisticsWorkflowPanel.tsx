import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, ClipboardList, Send, Truck } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { FormField } from '@/components/forms/FormField';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { formatNumber } from '@/lib/utils/formatters';
import {
  createOperationalRequest,
  fetchOperationalRequests,
  requestKeys,
} from '@/services/requests.service';

export function LogisticsWorkflowPanel() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, profile } = useAuth();
  const { pushToast } = useToast();
  const orgId = activeOrg?.id ?? '';
  const actorName = profile?.full_name || profile?.email || 'Logistics Staff';

  const [eventType, setEventType] = useState<'accepted' | 'sent'>('sent');
  const [destination, setDestination] = useState('');
  const [sku, setSku] = useState('SKU-TOYS-01');
  const [qty, setQty] = useState('25');
  const [carrier, setCarrier] = useState('');
  const [vehicleReg, setVehicleReg] = useState('');

  const dispatchQuery = useQuery({
    queryKey: requestKeys.list(orgId, 'dispatch'),
    queryFn: () => fetchOperationalRequests(orgId, 'dispatch'),
    enabled: Boolean(orgId),
  });

  const rows = dispatchQuery.data ?? [];
  const submittedCount = rows.filter((r) => r.status === 'submitted').length;
  const managerReviewCount = rows.filter((r) => r.status === 'under_review').length;
  const execInformedCount = rows.filter((r) => r.status === 'approved' || r.status === 'resolved').length;

  const raiseMutation = useMutation({
    mutationFn: () => {
      const label = eventType === 'accepted' ? 'Shipment Accepted' : 'Shipment Sent';
      return createOperationalRequest({
        orgId,
        category: 'dispatch',
        priority: eventType === 'sent' ? 'high' : 'normal',
        title: `${label}: ${sku.trim() || 'SKU'} → ${destination.trim() || 'Destination'}`,
        destinationOrSupplier: destination.trim(),
        sku: sku.trim(),
        productName: sku.trim(),
        requestedQty: Number(qty) || 1,
        carrierName: carrier.trim() || undefined,
        vehicleRegistration: vehicleReg.trim() || undefined,
        reason: `${label} logged by Logistics — awaiting Manager approval before Executive notification.`,
        actorName,
      });
    },
    onSuccess: async (created) => {
      setDestination('');
      setCarrier('');
      setVehicleReg('');
      await queryClient.invalidateQueries({ queryKey: requestKeys.all });
      pushToast({
        variant: 'success',
        title: t('logisticsFlow.raisedToast', { token: created.token_code }),
      });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: err instanceof Error ? err.message : t('errors.generic'),
      });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!destination.trim() || !sku.trim()) return;
    raiseMutation.mutate();
  };

  return (
    <div className="space-y-4">
      {/* 3-stage pipeline: Logistics -> Manager -> Executive */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Truck className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{t('logisticsFlow.pipelineTitle')}</span>
            </CardTitle>
            <CardDescription>{t('logisticsFlow.pipelineDesc')}</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/shipments?action=new"
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--color-primary)] px-3 text-xs font-medium text-white hover:opacity-90"
            >
              <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('logisticsFlow.fillShipmentForm')}</span>
            </Link>
            <Link
              to="/requests?tab=dispatch"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--color-border)] px-3 text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
            >
              <span>{t('logisticsFlow.openQueue')}</span>
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="flex items-center justify-between rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)]/50 p-3">
              <div>
                <div className="text-xs font-medium text-[var(--color-text-muted)]">
                  {t('logisticsFlow.stage1')}
                </div>
                <div className="text-xl font-bold text-[var(--color-text)]">
                  {formatNumber(submittedCount, i18n.language)}
                </div>
              </div>
              <ArrowRight className="hidden h-4 w-4 text-[var(--color-text-muted)] md:block" aria-hidden="true" />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)]/40 p-3">
              <div>
                <div className="text-xs font-medium text-[var(--color-text-muted)]">
                  {t('logisticsFlow.stage2')}
                </div>
                <div className="text-xl font-bold text-[var(--color-warning)]">
                  {formatNumber(managerReviewCount, i18n.language)}
                </div>
              </div>
              <ArrowRight className="hidden h-4 w-4 text-[var(--color-text-muted)] md:block" aria-hidden="true" />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[var(--color-success-border)] bg-[var(--color-success-bg)]/40 p-3">
              <div>
                <div className="text-xs font-medium text-[var(--color-text-muted)]">
                  {t('logisticsFlow.stage3')}
                </div>
                <div className="text-xl font-bold text-[var(--color-success)]">
                  {formatNumber(execInformedCount, i18n.language)}
                </div>
              </div>
              <CheckCircle2 className="h-4 w-4 text-[var(--color-success)]" aria-hidden="true" />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quick Raise Shipment Accepted / Sent Form */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Send className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
            <span>{t('logisticsFlow.raiseTitle')}</span>
          </CardTitle>
          <CardDescription>{t('logisticsFlow.raiseDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={eventType === 'accepted' ? 'primary' : 'secondary'}
                onClick={() => setEventType('accepted')}
              >
                {t('logisticsFlow.markAccepted')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={eventType === 'sent' ? 'primary' : 'secondary'}
                onClick={() => setEventType('sent')}
              >
                {t('logisticsFlow.markSent')}
              </Button>
              <Badge variant="info">{t('logisticsFlow.awaitingManagerBadge')}</Badge>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <FormField id="lf-dest" label={t('shipments.destination')} required>
                <input
                  id="lf-dest"
                  required
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="Jaipur Hub, RJ"
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="lf-sku" label={t('inventory.sku')} required>
                <input
                  id="lf-sku"
                  required
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="lf-qty" label={t('inventory.quantity')} required>
                <input
                  id="lf-qty"
                  type="number"
                  min={1}
                  required
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="lf-carrier" label={t('requests.fields.carrier')}>
                <input
                  id="lf-carrier"
                  value={carrier}
                  onChange={(e) => setCarrier(e.target.value)}
                  placeholder="Bharat Freight"
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="lf-vehicle" label={t('requests.fields.vehicle')}>
                <input
                  id="lf-vehicle"
                  value={vehicleReg}
                  onChange={(e) => setVehicleReg(e.target.value)}
                  placeholder="DL-01-FR-4821"
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
            </div>
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={raiseMutation.isPending}>
                <Send className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {raiseMutation.isPending ? t('actions.saving') : t('logisticsFlow.submitForManager')}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
