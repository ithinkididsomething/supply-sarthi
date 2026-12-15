import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { StatusBadge, type SemanticStatus } from '@/components/feedback/StatusBadge';
import { PageHeader } from '@/components/navigation/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { mapAppError } from '@/lib/errors';
import { formatDateTime } from '@/lib/utils/formatters';
import {
  approveCvEvent,
  type CvEventRow,
  type CvEventStatus,
  fetchCvEvents,
  integrationKeys,
  rejectCvEvent,
} from '@/services/integrations.service';
import { inventoryKeys } from '@/services/inventory.service';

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
  const canReview = activeRole === 'admin' || activeRole === 'warehouse_manager';

  const [statusFilter, setStatusFilter] = useState<CvEventStatus | ''>('');
  const [rawTarget, setRawTarget] = useState<CvEventRow | null>(null);
  const [rejectTarget, setRejectTarget] = useState<CvEventRow | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const query = useQuery({
    queryKey: integrationKeys.cvEvents(orgId, statusFilter),
    queryFn: () => fetchCvEvents(orgId, statusFilter),
    enabled: Boolean(orgId),
  });

  const approveMutation = useMutation({
    mutationFn: (row: CvEventRow) =>
      approveCvEvent({
        cvEventId: row.id,
        note: 'Approved from CV Detections queue',
      }),
    onSuccess: () => {
      setErrorKey(null);
      void queryClient.invalidateQueries({ queryKey: integrationKeys.all });
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
    },
    onError: (err) => setErrorKey(mapAppError(err).messageKey),
  });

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
              <button
                type="button"
                disabled={approveMutation.isPending}
                onClick={() => approveMutation.mutate(row)}
                className="rounded-md bg-[var(--color-primary)] px-2 py-1 text-xs font-medium text-white"
              >
                {t('integrations.approve')}
              </button>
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
