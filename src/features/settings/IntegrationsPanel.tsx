import { useQuery } from '@tanstack/react-query';
import { Lock, PlugZap } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/StateViews';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { mapAppError } from '@/lib/errors';
import { formatDateTime } from '@/lib/utils/formatters';
import {
  fetchIntegrationHealthSummary,
  integrationKeys,
} from '@/services/integrations.service';

export function IntegrationsPanel() {
  const { t, i18n } = useTranslation();
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id ?? '';

  const healthQuery = useQuery({
    queryKey: integrationKeys.health(orgId),
    queryFn: () => fetchIntegrationHealthSummary(orgId),
    enabled: Boolean(orgId),
  });

  return (
    <div className="space-y-4">
      <Card className="border-[var(--color-info-border)] bg-[var(--color-info-bg)]/30">
        <CardContent className="flex items-start gap-3 p-4 text-xs text-[var(--color-text-muted)]">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-info)]" aria-hidden="true" />
          <p>{t('integrationsPanel.secretsNotice')}</p>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('integrationsPanel.cvBoundaryTitle')}</CardTitle>
            <CardDescription>{t('integrationsPanel.cvBoundaryDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between text-sm">
            <span className="text-[var(--color-text-muted)]">
              {t('integrationsPanel.pendingReviews')}
            </span>
            <Badge variant="warning">{healthQuery.data?.cv_events_pending ?? 0}</Badge>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('integrationsPanel.expiryBoundaryTitle')}</CardTitle>
            <CardDescription>{t('integrationsPanel.expiryBoundaryDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between text-sm">
            <span className="text-[var(--color-text-muted)]">
              {t('integrationsPanel.trackedBatches')}
            </span>
            <Badge variant="info">{healthQuery.data?.expiry_tracked_batches ?? 0}</Badge>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PlugZap className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
            <span>{t('integrationsPanel.clientsTitle')}</span>
          </CardTitle>
          <CardDescription>{t('integrationsPanel.clientsDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          {healthQuery.isLoading ? (
            <LoadingState />
          ) : healthQuery.error ? (
            <ErrorState
              message={t(mapAppError(healthQuery.error).messageKey)}
              onRetry={() => void healthQuery.refetch()}
            />
          ) : (healthQuery.data?.clients ?? []).length === 0 ? (
            <EmptyState description={t('integrationsPanel.noClients')} />
          ) : (
            <div className="divide-y divide-[var(--color-border)]">
              {(healthQuery.data?.clients ?? []).map((client) => (
                <div
                  key={client.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <div>
                    <div className="font-medium text-[var(--color-text)]">{client.name}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {client.scopes.map((scope) => (
                        <Badge key={scope} variant="neutral">
                          {scope}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <StatusBadge
                      status={client.is_active ? 'healthy' : 'inactive'}
                      label={
                        client.is_active
                          ? t('integrationsPanel.active')
                          : t('integrationsPanel.revoked')
                      }
                    />
                    <span className="text-[11px] text-[var(--color-text-muted)]">
                      {client.last_used_at
                        ? formatDateTime(client.last_used_at, i18n.language)
                        : t('integrationsPanel.neverUsed')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
