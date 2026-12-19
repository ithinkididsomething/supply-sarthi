import { useQuery } from '@tanstack/react-query';
import { ScanLine } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { fetchRecentCvScans } from '@/features/capture/scanner/supabaseCapture';
import { supabase } from '@/lib/supabase/client';
import { formatDateTime } from '@/lib/utils/formatters';

function formatOptionPair(primary: string, secondary: string): string {
  return `${primary} (${secondary})`;
}

export function RecentScansCorrectionsPanel() {
  const { t, i18n } = useTranslation();
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id ?? '';

  const recentScansQuery = useQuery({
    queryKey: ['cv', 'on-device-scans', orgId],
    queryFn: () => fetchRecentCvScans(orgId, 15),
    enabled: Boolean(orgId),
    retry: false,
  });

  const linkedEventIds = useMemo(
    () =>
      (recentScansQuery.data ?? [])
        .map((s) => s.linked_cv_event_id)
        .filter((id): id is string => Boolean(id)),
    [recentScansQuery.data],
  );

  const linkedEventsQuery = useQuery({
    queryKey: ['cv', 'on-device-scan-event-statuses', orgId, linkedEventIds.join(',')],
    queryFn: async () => {
      if (linkedEventIds.length === 0) return {} as Record<string, string>;
      const { data, error } = await supabase
        .from('cv_events' as never)
        .select('id, status')
        .in('id', linkedEventIds);
      if (error || !data) return {} as Record<string, string>;
      const map: Record<string, string> = {};
      for (const row of data as { id: string; status: string }[]) {
        map[row.id] = row.status;
      }
      return map;
    },
    enabled: Boolean(orgId) && linkedEventIds.length > 0,
    retry: false,
  });

  const rows = recentScansQuery.data ?? [];

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <ScanLine className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
          <span>{t('cvCapture.recentScansTitle')}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--color-border-strong)] px-4 py-6 text-center">
            <ScanLine className="h-7 w-7 text-[var(--color-text-subtle)]" aria-hidden="true" />
            <p className="mt-2 text-xs text-[var(--color-text-muted)]">{t('cvCapture.noScansYet')}</p>
          </div>
        ) : (
          rows.map((scan) => {
            const eventStatus = scan.linked_cv_event_id
              ? linkedEventsQuery.data?.[scan.linked_cv_event_id]
              : undefined;
            const correctionCount = Object.keys(scan.user_corrections ?? {}).length;
            const chipStatus: 'healthy' | 'pending' | null =
              eventStatus === 'approved'
                ? 'healthy'
                : correctionCount > 0
                  ? null
                  : 'pending';
            const chipLabel =
              eventStatus === 'approved'
                ? t('cvCapture.statusApproved')
                : correctionCount > 0
                  ? t('cvCapture.statusCorrected')
                  : t('cvCapture.statusPendingReview');
            return (
              <div
                key={scan.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--color-border)] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold">
                    {String(scan.raw_fields?.confirmed_barcode ?? scan.scan_type)}
                  </span>
                  <span className="ml-2 text-[var(--color-text-muted)]">
                    {formatDateTime(scan.created_at, i18n.language)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {correctionCount > 0 ? (
                    <span className="text-[var(--color-text-muted)]">
                      {formatOptionPair(t('cvCapture.corrections'), String(correctionCount))}
                    </span>
                  ) : null}
                  {chipStatus ? (
                    <StatusBadge status={chipStatus} label={chipLabel} />
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-info-border)] bg-[var(--color-info-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-info)]">
                      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                      {chipLabel}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
