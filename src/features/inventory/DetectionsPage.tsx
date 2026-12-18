import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { StatusBadge, type SemanticStatus } from '@/components/feedback/StatusBadge';
import { PageHeader } from '@/components/navigation/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import { formatDateTime } from '@/lib/utils/formatters';
import {
  approveCvEvent,
  type CvEventRow,
  type CvEventStatus,
  fetchCvEvents,
  integrationKeys,
  rejectCvEvent,
} from '@/services/integrations.service';
import { fetchBatches, inventoryKeys } from '@/services/inventory.service';
import { fetchLocations, warehouseKeys } from '@/services/warehouse.service';

const CV_SEMANTIC: Record<CvEventStatus, SemanticStatus> = {
  received: 'pending',
  pending_review: 'pending',
  approved: 'healthy',
  rejected: 'inactive',
  invalid: 'critical',
  duplicate: 'inactive',
};

export function DetectionsPage() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const canReview = hasPermission(activeRole, 'detections:review');

  const [statusFilter, setStatusFilter] = useState<CvEventStatus | ''>('');
  const [rawTarget, setRawTarget] = useState<CvEventRow | null>(null);
  const [rejectTarget, setRejectTarget] = useState<CvEventRow | null>(null);
  const [approveTarget, setApproveTarget] = useState<CvEventRow | null>(null);
  const [overrideBatchId, setOverrideBatchId] = useState('');
  const [overrideLocationId, setOverrideLocationId] = useState('');
  const [overrideQuantity, setOverrideQuantity] = useState('');
  const [approveNote, setApproveNote] = useState('');
  const [drawerValidationError, setDrawerValidationError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const query = useQuery({
    queryKey: integrationKeys.cvEvents(orgId, statusFilter),
    queryFn: () => fetchCvEvents(orgId, statusFilter),
    enabled: Boolean(orgId),
  });

  const batchesQuery = useQuery({
    queryKey: inventoryKeys.batches(orgId, approveTarget?.product_id ?? undefined),
    queryFn: () => fetchBatches(orgId, approveTarget?.product_id ?? undefined),
    enabled: Boolean(orgId && approveTarget),
  });

  const locationsQuery = useQuery({
    queryKey: warehouseKeys.locations(orgId, approveTarget?.warehouse_id ?? undefined),
    queryFn: () => fetchLocations(orgId, approveTarget?.warehouse_id ?? undefined),
    enabled: Boolean(orgId && approveTarget),
  });

  const openApproveDrawer = (row: CvEventRow, missingWarning = false) => {
    setApproveTarget(row);
    setOverrideBatchId(row.batch_id ?? '');
    setOverrideLocationId(row.location_id ?? '');
    setOverrideQuantity(row.quantity !== null ? String(row.quantity) : '');
    setApproveNote('');
    setDrawerValidationError(missingWarning ? 'integrations.missingBatchOrLocation' : null);
  };

  const approveMutation = useMutation({
    mutationFn: (input: {
      cvEventId: string;
      batchId?: string | null;
      locationId?: string | null;
      quantity?: number | null;
      note?: string;
    }) =>
      approveCvEvent({
        cvEventId: input.cvEventId,
        batchId: input.batchId,
        locationId: input.locationId,
        quantity: input.quantity,
        note: input.note?.trim() || 'Approved from CV Detections queue',
      }),
    onSuccess: () => {
      setErrorKey(null);
      setApproveTarget(null);
      setDrawerValidationError(null);
      void queryClient.invalidateQueries({ queryKey: integrationKeys.all });
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
    },
    onError: (err) => setErrorKey(mapAppError(err).messageKey),
  });

  const handleDirectApprove = (row: CvEventRow) => {
    if (!row.batch_id || !row.location_id || row.quantity === null || row.quantity <= 0) {
      openApproveDrawer(row, true);
      return;
    }
    approveMutation.mutate({ cvEventId: row.id });
  };

  const handleDrawerApprove = () => {
    if (!approveTarget) {
      return;
    }
    const qtyNum = Number(overrideQuantity);
    if (!overrideBatchId || !overrideLocationId || !Number.isFinite(qtyNum) || qtyNum <= 0) {
      setDrawerValidationError('integrations.missingBatchOrLocation');
      return;
    }
    setDrawerValidationError(null);
    approveMutation.mutate({
      cvEventId: approveTarget.id,
      batchId: overrideBatchId,
      locationId: overrideLocationId,
      quantity: qtyNum,
      note: approveNote,
    });
  };

  const rejectMutation = useMutation({
    mutationFn: (row: CvEventRow) => rejectCvEvent(row.id, 'Rejected by reviewer'),
    onSuccess: () => {
      setRejectTarget(null);
      setErrorKey(null);
      void queryClient.invalidateQueries({ queryKey: integrationKeys.all });
    },
    onError: (err) => {
      setRejectTarget(null);
      setErrorKey(mapAppError(err).messageKey);
    },
  });

  const formatConfidence = (c: number | null, low: boolean) =>
    `${c !== null ? `${Math.round(c * 100)}%` : '-'}${low ? ` (${t('integrations.lowConfidence')})` : ''}`;

  const columns: DataTableColumn<CvEventRow>[] = [
    { key: 'type', header: t('integrations.eventType'), render: (r) => r.event_type },
    { key: 'dir', header: t('integrations.direction'), render: (r) => r.direction ?? '-' },
    {
      key: 'qty',
      header: t('inventory.quantity'),
      render: (r) => (r.quantity !== null ? String(r.quantity) : '-'),
    },
    {
      key: 'conf',
      header: t('integrations.confidence'),
      render: (r) => formatConfidence(r.confidence, r.low_confidence_flag),
    },
    {
      key: 'status',
      header: t('logistics.status'),
      render: (r) => <StatusBadge status={CV_SEMANTIC[r.status]} label={r.status} />,
    },
    {
      key: 'time',
      header: t('inventory.timestamp'),
      render: (r) => formatDateTime(r.occurred_at, i18n.language),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('integrations.detectionsTitle')}
        description={t('integrations.detectionsDescription')}
      />

      {errorKey ? (
        <div
          role="alert"
          className="rounded-md border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-sm text-[var(--color-critical)]"
        >
          {t(errorKey)}
        </div>
      ) : null}

      <DataTable
        rows={query.data ?? []}
        columns={columns}
        getRowId={(r) => r.id}
        isLoading={query.isLoading}
        errorMessage={query.error ? t(mapAppError(query.error).messageKey) : undefined}
        onRetry={() => void query.refetch()}
        filterSlot={
          <select
            aria-label={t('logistics.status')}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as CvEventStatus | '')}
            className="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
          >
            <option value="">{t('logistics.allStatuses')}</option>
            <option value="pending_review">{t('integrations.pendingReview')}</option>
            <option value="invalid">{t('integrations.invalid')}</option>
            <option value="approved">{t('integrations.approved')}</option>
            <option value="rejected">{t('integrations.rejected')}</option>
          </select>
        }
        rowActions={(row) => (
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setRawTarget(row)}
              className="rounded-md border border-[var(--color-border)] px-2 py-1 text-xs"
            >
              {t('integrations.viewPayload')}
            </button>
            {canReview && row.status === 'pending_review' ? (
              <>
                <button
                  type="button"
                  disabled={approveMutation.isPending}
                  onClick={() => openApproveDrawer(row)}
                  className="rounded-md border border-[var(--color-border-strong)] px-2 py-1 text-xs font-medium text-[var(--color-text)]"
                >
                  {t('integrations.editAndApprove')}
                </button>
                <button
                  type="button"
                  disabled={approveMutation.isPending}
                  onClick={() => handleDirectApprove(row)}
                  className="rounded-md bg-[var(--color-primary)] px-2 py-1 text-xs font-medium text-white"
                >
                  {t('integrations.approve')}
                </button>
              </>
            ) : null}
            {canReview && (row.status === 'pending_review' || row.status === 'invalid') ? (
              <button
                type="button"
                onClick={() => setRejectTarget(row)}
                className="rounded-md border border-[var(--color-critical-border)] px-2 py-1 text-xs text-[var(--color-critical)]"
              >
                {t('integrations.reject')}
              </button>
            ) : null}
          </div>
        )}
      />

      {approveTarget ? (
        <section
          role="dialog"
          aria-modal="false"
          aria-label={t('integrations.approveModalTitle')}
          className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-4 shadow-sm"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--color-text)]">
              {t('integrations.approveModalTitle')}
            </h3>
            <button
              type="button"
              onClick={() => {
                setApproveTarget(null);
                setDrawerValidationError(null);
              }}
              className="text-xs text-[var(--color-text-muted)] hover:underline"
            >
              {t('actions.cancel')}
            </button>
          </div>

          {drawerValidationError ? (
            <div
              role="alert"
              className="mb-3 rounded-md border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-3 py-2 text-xs text-[var(--color-warning)]"
            >
              {t(drawerValidationError)}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="approve-batch"
                className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
              >
                {t('integrations.selectBatch')}
              </label>
              <select
                id="approve-batch"
                value={overrideBatchId}
                onChange={(e) => setOverrideBatchId(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
              >
                <option value="">{t('integrations.selectBatch')}</option>
                {(batchesQuery.data ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.expiry_date ? `${b.batch_number} (${b.expiry_date})` : b.batch_number}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="approve-location"
                className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
              >
                {t('integrations.selectLocation')}
              </label>
              <select
                id="approve-location"
                value={overrideLocationId}
                onChange={(e) => setOverrideLocationId(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
              >
                <option value="">{t('integrations.selectLocation')}</option>
                {(locationsQuery.data ?? []).map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {[loc.location_code, loc.location_name].join(' - ')}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="approve-qty"
                className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
              >
                {t('inventory.quantity')}
              </label>
              <input
                id="approve-qty"
                type="number"
                min="0.001"
                step="any"
                value={overrideQuantity}
                onChange={(e) => setOverrideQuantity(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="approve-note"
                className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
              >
                {t('integrations.approveNote')}
              </label>
              <input
                id="approve-note"
                type="text"
                value={approveNote}
                onChange={(e) => setApproveNote(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
              />
            </div>
          </div>

          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setApproveTarget(null);
                setDrawerValidationError(null);
              }}
              className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs"
            >
              {t('actions.cancel')}
            </button>
            <button
              type="button"
              disabled={approveMutation.isPending}
              onClick={handleDrawerApprove}
              className="rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
            >
              {t('integrations.approve')}
            </button>
          </div>
        </section>
      ) : null}

      {rawTarget ? (
        <div
          className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4"
          role="region"
          aria-label={t('integrations.viewPayload')}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-semibold">{rawTarget.event_id}</span>
            <button
              type="button"
              onClick={() => setRawTarget(null)}
              className="text-xs text-[var(--color-text-muted)] hover:underline"
            >
              {t('actions.cancel')}
            </button>
          </div>
          <pre className="max-h-64 overflow-auto rounded bg-slate-950 p-3 text-xs text-slate-100">
            {JSON.stringify(rawTarget.raw_payload, null, 2)}
          </pre>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        title={t('integrations.rejectTitle')}
        description={t('integrations.rejectDescription')}
        destructive
        loading={rejectMutation.isPending}
        onCancel={() => setRejectTarget(null)}
        onConfirm={() => {
          if (rejectTarget) {
            rejectMutation.mutate(rejectTarget);
          }
        }}
      />
    </div>
  );
}
