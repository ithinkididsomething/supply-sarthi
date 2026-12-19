import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, MessageSquare, Plus, QrCode, Ticket, Truck, XCircle } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/StateViews';
import { StatusBadge, type SemanticStatus } from '@/components/feedback/StatusBadge';
import { FormField } from '@/components/forms/FormField';
import { WorkspaceLayout, useWorkspaceTab } from '@/components/layout/WorkspaceLayout';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/Toast';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import { formatDateTime } from '@/lib/utils/formatters';
import {
  createOperationalRequest,
  fetchOperationalRequests,
  type OperationalRequest,
  type RequestCategory,
  type RequestPriority,
  type RequestStatus,
  requestKeys,
  updateRequestStatus,
} from '@/services/requests.service';

const STATUS_SEMANTIC: Record<RequestStatus, SemanticStatus> = {
  draft: 'inactive',
  submitted: 'pending',
  under_review: 'pending',
  needs_clarification: 'pending',
  approved: 'healthy',
  rejected: 'critical',
  in_progress: 'pending',
  partially_received: 'pending',
  resolved: 'healthy',
  closed: 'inactive',
};

export function RequestsWorkspacePage() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole, profile, isDemoSession } = useAuth();
  const { pushToast } = useToast();
  const orgId = activeOrg?.id ?? '';
  const actorName = profile?.full_name || profile?.email || 'User';

  const canCreateDispatch = hasPermission(activeRole, 'requests:create:dispatch');
  const canCreateReceiving = hasPermission(activeRole, 'requests:create:receiving');
  const canCreateShortage = hasPermission(activeRole, 'requests:create:shortage');
  const canApprove = hasPermission(activeRole, 'requests:approve');

  const { activeTab, setActiveTab } = useWorkspaceTab('all', [
    'all',
    'dispatch',
    'receiving',
    'shortage',
    'approvals',
  ]);

  const [showCreate, setShowCreate] = useState(false);
  const [category, setCategory] = useState<RequestCategory>(
    canCreateDispatch ? 'dispatch' : canCreateReceiving ? 'receiving' : 'shortage',
  );
  const [priority, setPriority] = useState<RequestPriority>('normal');
  const [title, setTitle] = useState('');
  const [destOrSupplier, setDestOrSupplier] = useState('');
  const [sku, setSku] = useState('');
  const [productName, setProductName] = useState('');
  const [qty, setQty] = useState('25');
  const [reason, setReason] = useState('');
  const [carrier, setCarrier] = useState('');
  const [vehicleReg, setVehicleReg] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [selected, setSelected] = useState<OperationalRequest | null>(null);
  const [commentText, setCommentText] = useState('');
  const [actualQtyInput, setActualQtyInput] = useState('');

  const queryCategory =
    activeTab === 'dispatch' || activeTab === 'receiving' || activeTab === 'shortage'
      ? activeTab
      : 'all';

  const requestsQuery = useQuery({
    queryKey: requestKeys.list(orgId, queryCategory),
    queryFn: () => fetchOperationalRequests(orgId, queryCategory),
    enabled: Boolean(orgId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createOperationalRequest({
        orgId,
        category,
        priority,
        title,
        destinationOrSupplier: destOrSupplier,
        sku,
        productName,
        requestedQty: Number(qty) || 0,
        reason,
        carrierName: carrier,
        vehicleRegistration: vehicleReg,
        actorName,
      }),
    onSuccess: (created) => {
      setShowCreate(false);
      setTitle('');
      setDestOrSupplier('');
      setSku('');
      setProductName('');
      setReason('');
      setCarrier('');
      setVehicleReg('');
      setFormError(null);
      pushToast({
        title: t('requests.createdToast', { token: created.token_code }),
        variant: 'success',
      });
      void queryClient.invalidateQueries({ queryKey: requestKeys.all });
    },
    onError: (err) => setFormError(err instanceof Error ? err.message : t('errors.generic')),
  });

  const statusMutation = useMutation({
    mutationFn: (vars: {
      id: string;
      status: RequestStatus;
      comment?: string;
      actualQty?: number | null;
    }) =>
      updateRequestStatus({
        id: vars.id,
        status: vars.status,
        actorName,
        comment: vars.comment,
        actualQty: vars.actualQty,
      }),
    onSuccess: () => {
      setCommentText('');
      setActualQtyInput('');
      setSelected(null);
      void queryClient.invalidateQueries({ queryKey: requestKeys.all });
    },
  });

  const handlePrefill = () => {
    if (category === 'dispatch') {
      setTitle('Dispatch 30 Toy Sets to Mumbai Retail');
      setDestOrSupplier('Mumbai Port Fulfillment');
      setSku('SKU-TOYS-01');
      setProductName('Wooden Building Blocks Set');
      setQty('30');
      setCarrier('Bharat Freight Express');
      setVehicleReg('DL-01-FR-4821');
      setReason('Scheduled store replenishment');
    } else if (category === 'receiving') {
      setTitle('Inbound Tyre Shipment (PO-5091)');
      setDestOrSupplier('Apollo Tyre Works, Pune');
      setSku('SKU-TYRE-02');
      setProductName('All-Terrain Radial Tyre 17in');
      setQty('80');
      setCarrier('WestCoast Cargo');
      setVehicleReg('MH-12-LG-7734');
      setReason('Quarterly bulk replenishment');
    } else {
      setTitle('Shortage: Insulated Steel Bottle Pack');
      setDestOrSupplier('Delhi NCR Central Hub');
      setSku('SKU-PACK-04');
      setProductName('Insulated Steel Bottle Pack');
      setQty('100');
      setReason('Stock below target threshold during peak demand');
    }
  };

  const rows = (requestsQuery.data ?? []).filter((r) =>
    activeTab === 'approvals'
      ? ['submitted', 'under_review', 'needs_clarification'].includes(r.status)
      : true,
  );

  const canCreateAny = canCreateDispatch || canCreateReceiving || canCreateShortage;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    createMutation.mutate();
  };

  const formatReqSummary = (r: OperationalRequest) =>
    `${r.destination_or_supplier} · ${r.sku} · Qty: ${r.requested_qty}${
      r.actual_qty !== null ? ` (Received: ${r.actual_qty})` : ''
    }`;
  const formatPair = (label: string, value: string | number) => `${label}: ${value}`;
  const formatActualPair = (r: OperationalRequest) =>
    `${t('requests.actualQty')}: ${r.actual_qty} (Damaged: ${r.damaged_qty})`;
  const formatActLine = (actor: string, action: string) => `${actor} — ${action}`;

  return (
    <WorkspaceLayout
      title={t('requests.title')}
      subtitle={t('requests.subtitle')}
      actions={
        canCreateAny ? (
          <Button size="sm" onClick={() => setShowCreate((prev) => !prev)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('requests.newToken')}
          </Button>
        ) : undefined
      }
      tabs={[
        { id: 'all', label: t('requests.tabs.all') },
        { id: 'dispatch', label: t('requests.tabs.dispatch') },
        { id: 'receiving', label: t('requests.tabs.receiving') },
        { id: 'shortage', label: t('requests.tabs.shortage') },
        { id: 'approvals', label: t('requests.tabs.approvals'), visible: canApprove },
      ]}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      <div className="space-y-4">
        {showCreate && canCreateAny ? (
          <Card className="border-[var(--color-primary)]/30">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm">{t('requests.newToken')}</CardTitle>
              {isDemoSession ? (
                <Button size="sm" variant="secondary" onClick={handlePrefill}>
                  {t('demoTools.prefill')}
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {formError ? (
                  <div
                    role="alert"
                    className="col-span-full rounded-md border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-xs text-[var(--color-critical)]"
                  >
                    {formError}
                  </div>
                ) : null}
                <FormField id="req-cat" label={t('requests.fields.category')} required>
                  <select
                    id="req-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as RequestCategory)}
                    className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                  >
                    {canCreateDispatch ? (
                      <option value="dispatch">{t('requests.tabs.dispatch')}</option>
                    ) : null}
                    {canCreateReceiving ? (
                      <option value="receiving">{t('requests.tabs.receiving')}</option>
                    ) : null}
                    {canCreateShortage ? (
                      <option value="shortage">{t('requests.tabs.shortage')}</option>
                    ) : null}
                  </select>
                </FormField>
                <FormField id="req-priority" label={t('requests.fields.priority')} required>
                  <select
                    id="req-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as RequestPriority)}
                    className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                  >
                    <option value="low">{t('requests.priority.low')}</option>
                    <option value="normal">{t('requests.priority.normal')}</option>
                    <option value="high">{t('requests.priority.high')}</option>
                    <option value="urgent">{t('requests.priority.urgent')}</option>
                  </select>
                </FormField>
                <FormField id="req-title" label={t('requests.fields.title')} required>
                  <input
                    id="req-title"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                  />
                </FormField>
                <FormField id="req-sku" label={t('inventory.sku')} required>
                  <input
                    id="req-sku"
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                  />
                </FormField>
                <FormField id="req-prod" label={t('inventory.productName')} required>
                  <input
                    id="req-prod"
                    required
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                  />
                </FormField>
                <FormField id="req-qty" label={t('inventory.quantity')} required>
                  <input
                    id="req-qty"
                    type="number"
                    min={1}
                    required
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                  />
                </FormField>
                <FormField id="req-party" label={t('requests.fields.party')} required>
                  <input
                    id="req-party"
                    required
                    value={destOrSupplier}
                    onChange={(e) => setDestOrSupplier(e.target.value)}
                    className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                  />
                </FormField>
                {category !== 'shortage' ? (
                  <>
                    <FormField id="req-carrier" label={t('requests.fields.carrier')}>
                      <input
                        id="req-carrier"
                        value={carrier}
                        onChange={(e) => setCarrier(e.target.value)}
                        className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                      />
                    </FormField>
                    <FormField id="req-veh" label={t('requests.fields.vehicle')}>
                      <input
                        id="req-veh"
                        value={vehicleReg}
                        onChange={(e) => setVehicleReg(e.target.value)}
                        className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                      />
                    </FormField>
                  </>
                ) : null}
                <FormField id="req-reason" label={t('inventory.reason')}>
                  <input
                    id="req-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                  />
                </FormField>
                <div className="flex items-end justify-end gap-2 sm:col-span-2 lg:col-span-3">
                  <Button type="button" variant="ghost" onClick={() => setShowCreate(false)}>
                    {t('actions.cancel')}
                  </Button>
                  <Button type="submit" isLoading={createMutation.isPending}>
                    {t('requests.submitToken')}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : null}

        {requestsQuery.isLoading ? (
          <LoadingState />
        ) : requestsQuery.error ? (
          <ErrorState
            message={t(mapAppError(requestsQuery.error).messageKey)}
            onRetry={() => void requestsQuery.refetch()}
          />
        ) : rows.length === 0 ? (
          <EmptyState description={t('requests.empty')} />
        ) : (
          <div className="space-y-3">
            {rows.map((req) => (
              <Card key={req.id} className="transition-colors hover:border-[var(--color-primary)]/60">
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[var(--color-primary)]">
                        <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                        {req.token_code}
                      </span>
                      <Badge variant="neutral">{t(`requests.tabs.${req.category}`)}</Badge>
                      <Badge
                        variant={
                          req.priority === 'urgent'
                            ? 'critical'
                            : req.priority === 'high'
                              ? 'warning'
                              : 'neutral'
                        }
                      >
                        {t(`requests.priority.${req.priority}`)}
                      </Badge>
                    </div>
                    <div className="font-semibold text-[var(--color-text)]">{req.title}</div>
                    <div className="text-xs text-[var(--color-text-muted)]">
                      {formatReqSummary(req)}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      status={STATUS_SEMANTIC[req.status]}
                      label={t(`requests.status.${req.status}`)}
                    />
                    {req.category === 'dispatch' && req.status === 'approved' ? (
                      <Link
                        to={`/shipments?action=new&fromToken=${encodeURIComponent(req.id)}&dest=${encodeURIComponent(req.destination_or_supplier)}&carrier=${encodeURIComponent(req.carrier_name ?? '')}&qty=${encodeURIComponent(String(req.requested_qty))}`}
                        className="inline-flex h-8 items-center gap-1 rounded-md bg-[var(--color-primary)] px-2.5 text-xs font-medium text-white hover:opacity-90"
                      >
                        <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('requests.createShipment')}</span>
                      </Link>
                    ) : null}
                    {req.category === 'receiving' && req.status !== 'resolved' && req.status !== 'closed' ? (
                      <Link
                        to={`/scan?token=${encodeURIComponent(req.id)}`}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--color-border)] px-2.5 text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                      >
                        <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('requests.scanToReceive')}</span>
                      </Link>
                    ) : null}
                    <Button size="sm" variant="secondary" onClick={() => setSelected(req)}>
                      {t('requests.openToken')}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.token_code} — ${selected.title}` : ''}
        description={selected ? selected.reason : undefined}
      >
        {selected ? (
          <div className="space-y-4 text-sm">
            <div className="grid gap-2 rounded-lg bg-[var(--color-surface-muted)] p-3 text-xs sm:grid-cols-2">
              <div>{formatPair(t('inventory.sku'), selected.sku)}</div>
              <div>{formatPair(t('requests.fields.party'), selected.destination_or_supplier)}</div>
              <div>{formatPair(t('inventory.quantity'), selected.requested_qty)}</div>
              {selected.actual_qty !== null ? (
                <div>{formatActualPair(selected)}</div>
              ) : null}
              {selected.carrier_name ? (
                <div>{formatPair(t('requests.fields.carrier'), selected.carrier_name)}</div>
              ) : null}
              {selected.vehicle_registration ? (
                <div>{formatPair(t('requests.fields.vehicle'), selected.vehicle_registration)}</div>
              ) : null}
            </div>

            {selected.category === 'receiving' && canCreateReceiving ? (
              <div className="flex items-end gap-2">
                <FormField id="partial-qty" label={t('requests.recordActualQty')}>
                  <input
                    id="partial-qty"
                    type="number"
                    min={0}
                    value={actualQtyInput}
                    onChange={(e) => setActualQtyInput(e.target.value)}
                    className="h-9 w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 text-sm"
                  />
                </FormField>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const n = Number(actualQtyInput);
                    statusMutation.mutate({
                      id: selected.id,
                      status: n < selected.requested_qty ? 'partially_received' : 'resolved',
                      actualQty: n,
                      comment: `Recorded actual received quantity: ${n} / ${selected.requested_qty}`,
                    });
                  }}
                >
                  {t('requests.saveReceipt')}
                </Button>
              </div>
            ) : null}

            <div className="space-y-2">
              <FormField id="token-comment" label={t('requests.addComment')}>
                <input
                  id="token-comment"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <div className="flex flex-wrap gap-2">
                {canApprove ? (
                  <>
                    <Button
                      size="sm"
                      onClick={() =>
                        statusMutation.mutate({
                          id: selected.id,
                          status: 'approved',
                          comment: commentText,
                        })
                      }
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      {t('requests.approve')}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        statusMutation.mutate({
                          id: selected.id,
                          status: 'needs_clarification',
                          comment: commentText,
                        })
                      }
                    >
                      <MessageSquare className="h-4 w-4" aria-hidden="true" />
                      {t('requests.clarify')}
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        statusMutation.mutate({
                          id: selected.id,
                          status: 'rejected',
                          comment: commentText,
                        })
                      }
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      {t('requests.reject')}
                    </Button>
                  </>
                ) : null}
              </div>
            </div>

            {selected.activity.length > 0 ? (
              <div className="border-t border-[var(--color-border)] pt-3">
                <div className="mb-2 text-xs font-semibold text-[var(--color-text-muted)]">
                  {t('requests.activityTitle')}
                </div>
                <div className="space-y-1.5 text-xs">
                  {selected.activity.map((act) => (
                    <div key={act.id} className="flex justify-between gap-2 text-[var(--color-text-muted)]">
                      <span>{formatActLine(act.actor_name, act.action)}</span>
                      <span>{formatDateTime(act.created_at, i18n.language)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </WorkspaceLayout>
  );
}
