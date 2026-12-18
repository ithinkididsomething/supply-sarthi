import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/StateViews';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import { formatDateTime } from '@/lib/utils/formatters';
import { auditKeys, fetchAuditLogs } from '@/services/audit.service';

export function AuditLogsPanel() {
  const { t, i18n } = useTranslation();
  const { activeOrg, activeRole } = useAuth();
  const orgId = activeOrg?.id ?? '';

  const isFullAudit = hasPermission(activeRole, 'settings:technical:read');
  const isOperationalAudit = hasPermission(activeRole, 'audit:operational');

  const auditQuery = useQuery({
    queryKey: auditKeys.list(orgId, activeRole, 50),
    queryFn: () => fetchAuditLogs(orgId, activeRole, 50, 0),
    enabled: Boolean(orgId),
  });

  const scopeBadge = isFullAudit
    ? t('audit.scopeFull')
    : isOperationalAudit
      ? t('audit.scopeOperational')
      : t('audit.scopeActivity');

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
            <span>{t('audit.title')}</span>
          </CardTitle>
          <CardDescription>{t('audit.description')}</CardDescription>
        </div>
        <Badge variant="info">{scopeBadge}</Badge>
      </CardHeader>
      <CardContent>
        {auditQuery.isLoading ? (
          <LoadingState />
        ) : auditQuery.error ? (
          <ErrorState
            message={t(mapAppError(auditQuery.error).messageKey)}
            onRetry={() => void auditQuery.refetch()}
          />
        ) : (auditQuery.data ?? []).length === 0 ? (
          <EmptyState description={t('audit.empty')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                  <th className="px-3 py-2">{t('audit.columns.time')}</th>
                  <th className="px-3 py-2">{t('audit.columns.actor')}</th>
                  <th className="px-3 py-2">{t('audit.columns.action')}</th>
                  <th className="px-3 py-2">{t('audit.columns.entity')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {(auditQuery.data ?? []).map((entry) => (
                  <tr key={entry.id} className="hover:bg-[var(--color-surface-muted)]/50">
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs text-[var(--color-text-muted)]">
                      {formatDateTime(entry.created_at, i18n.language)}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-[var(--color-text)]">
                        {entry.actor_name || entry.actor_email || t('audit.systemActor')}
                      </div>
                      {entry.actor_email ? (
                        <div className="text-xs text-[var(--color-text-muted)]">
                          {entry.actor_email}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant="neutral">{entry.action}</Badge>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-[var(--color-text-muted)]">
                      <span className="font-medium text-[var(--color-text)]">
                        {entry.entity_type}
                      </span>
                      {entry.entity_id ? (
                        <span className="ml-1 font-mono">{entry.entity_id.slice(0, 12)}</span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
