import { useQuery } from '@tanstack/react-query';
import { Activity, Database, Radio, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { ErrorState, LoadingState } from '@/components/feedback/StateViews';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { useOrgRealtimeSync } from '@/hooks/useOrgRealtimeSync';
import { mapAppError } from '@/lib/errors';
import { formatDateTime } from '@/lib/utils/formatters';
import {
  fetchIntegrationHealthSummary,
  integrationKeys,
} from '@/services/integrations.service';

export function SystemHealthPanel() {
  const { t, i18n } = useTranslation();
  const { activeOrg, isDemoSession } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const realtimeState = useOrgRealtimeSync(orgId);

  const healthQuery = useQuery({
    queryKey: integrationKeys.health(orgId),
    queryFn: () => fetchIntegrationHealthSummary(orgId),
    enabled: Boolean(orgId),
  });

  if (healthQuery.isLoading) {
    return <LoadingState />;
  }

  if (healthQuery.error) {
    return (
      <ErrorState
        message={t(mapAppError(healthQuery.error).messageKey)}
        onRetry={() => void healthQuery.refetch()}
      />
    );
  }

  const data = healthQuery.data;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Database className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{t('systemHealth.backendLabel')}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <StatusBadge
              status="healthy"
              label={
                isDemoSession
                  ? t('systemHealth.demoStore')
                  : t('systemHealth.connected')
              }
            />
            <p className="text-xs text-[var(--color-text-muted)]">
              {t('systemHealth.checkedAt', {
                time: data?.checked_at ? formatDateTime(data.checked_at, i18n.language) : '-',
              })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Radio className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{t('systemHealth.realtimeLabel')}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <StatusBadge
              status={realtimeState === 'live' ? 'healthy' : 'pending'}
              label={t(`realtime.${realtimeState}`)}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <ShieldCheck className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{t('systemHealth.securityLabel')}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <StatusBadge status="healthy" label={t('systemHealth.rlsEnforced')} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
            <span>{t('systemHealth.signalsTitle')}</span>
          </CardTitle>
          <CardDescription>{t('systemHealth.signalsDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3">
            <div className="text-xs text-[var(--color-text-muted)]">
              {t('systemHealth.cvPending')}
            </div>
            <div className="mt-1 text-xl font-bold text-[var(--color-text)]">
              {data?.cv_events_pending ?? 0}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3">
            <div className="text-xs text-[var(--color-text-muted)]">
              {t('systemHealth.expirySoon')}
            </div>
            <div className="mt-1 text-xl font-bold text-[var(--color-text)]">
              {data?.expiry_expiring_soon ?? 0}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3">
            <div className="text-xs text-[var(--color-text-muted)]">
              {t('systemHealth.expiredBatches')}
            </div>
            <div className="mt-1 text-xl font-bold text-[var(--color-critical)]">
              {data?.expiry_expired ?? 0}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3">
            <div className="text-xs text-[var(--color-text-muted)]">
              {t('systemHealth.conditionAlerts')}
            </div>
            <div className="mt-1 text-xl font-bold text-[var(--color-warning)]">
              {data?.condition_alerts ?? 0}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
