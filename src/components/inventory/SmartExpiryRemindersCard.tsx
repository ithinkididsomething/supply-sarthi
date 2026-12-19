import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, BellRing, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { EmptyState, LoadingState } from '@/components/feedback/StateViews';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { classifyShelfLife, type ShelfLifeState } from '@/lib/inventory/shelfLife';
import { cn } from '@/lib/utils/cn';
import { fetchBatches, fetchInventoryOverview, inventoryKeys } from '@/services/inventory.service';

type ReminderFilter = 'all' | 'expired' | 'critical' | 'warning' | 'healthy';

function formatDaysLabel(days: number | null, expiredLabel: string, leftLabel: (n: number) => string): string {
  if (days === null) return '—';
  if (days <= 0) return expiredLabel;
  return leftLabel(days);
}

function formatBatchMeta(sku: string, batch: string, warehouse: string, location: string): string {
  return `${sku} · ${batch} · ${warehouse} (${location})`;
}

export function SmartExpiryRemindersCard() {
  const { t } = useTranslation();
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const [filter, setFilter] = useState<ReminderFilter>('all');

  const inventoryQuery = useQuery({
    queryKey: inventoryKeys.overview(orgId, 1, ''),
    queryFn: () => fetchInventoryOverview(orgId, 1, 100),
    enabled: Boolean(orgId),
  });
  const batchesQuery = useQuery({
    queryKey: inventoryKeys.batches(orgId),
    queryFn: () => fetchBatches(orgId),
    enabled: Boolean(orgId),
  });

  const assessed = useMemo(() => {
    const batchById = new Map((batchesQuery.data ?? []).map((b) => [b.id, b]));
    return (inventoryQuery.data?.rows ?? [])
      .map((row) => {
        const batch = batchById.get(row.batch_id);
        const shelf = classifyShelfLife(row.expiry_date ?? batch?.expiry_date, batch?.manufacturing_date);
        return { row, shelf };
      })
      .filter((item) => item.shelf.state !== 'no_expiry')
      .sort((a, b) => (a.shelf.daysRemaining ?? 9999) - (b.shelf.daysRemaining ?? 9999));
  }, [batchesQuery.data, inventoryQuery.data?.rows]);

  const counts = useMemo(() => {
    const res = { expired: 0, critical: 0, warning: 0, healthy: 0 };
    for (const item of assessed) {
      if (item.shelf.state === 'expired') res.expired += 1;
      else if (item.shelf.state === 'critical') res.critical += 1;
      else if (item.shelf.state === 'warning' || item.shelf.state === 'soon') res.warning += 1;
      else res.healthy += 1;
    }
    return res;
  }, [assessed]);

  const visible = useMemo(() => {
    if (filter === 'all') return assessed;
    if (filter === 'warning') {
      return assessed.filter((i) => i.shelf.state === 'warning' || i.shelf.state === 'soon');
    }
    return assessed.filter((i) => i.shelf.state === filter);
  }, [assessed, filter]);

  const badgeVariant = (state: ShelfLifeState): 'critical' | 'warning' | 'success' | 'neutral' => {
    if (state === 'expired' || state === 'critical') return 'critical';
    if (state === 'warning' || state === 'soon') return 'warning';
    if (state === 'healthy') return 'success';
    return 'neutral';
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <BellRing className="h-4 w-4 text-[var(--color-warning)]" aria-hidden="true" />
            <span>{t('shelfLife.title')}</span>
          </CardTitle>
          <CardDescription>{t('shelfLife.description')}</CardDescription>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {([
            { id: 'all', label: t('shelfLife.filters.all'), count: assessed.length },
            { id: 'expired', label: t('shelfLife.filters.expired'), count: counts.expired },
            { id: 'critical', label: t('shelfLife.filters.critical'), count: counts.critical },
            { id: 'warning', label: t('shelfLife.filters.warning'), count: counts.warning },
            { id: 'healthy', label: t('shelfLife.filters.healthy'), count: counts.healthy },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                filter === tab.id
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]',
              )}
            >
              <span>{tab.label}</span>
              <span className="rounded-full bg-black/10 px-1.5 text-[10px]">{tab.count}</span>
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        {inventoryQuery.isLoading ? (
          <LoadingState />
        ) : visible.length === 0 ? (
          <EmptyState description={t('shelfLife.empty')} />
        ) : (
          <ul className="divide-y divide-[var(--color-border)] rounded-lg border border-[var(--color-border)]">
            {visible.map(({ row, shelf }) => {
              const barPct = shelf.remainingPercent ?? (shelf.state === 'expired' ? 0 : shelf.state === 'critical' ? 8 : shelf.state === 'warning' ? 28 : 80);
              return (
                <li key={`${row.product_id}-${row.batch_id}`} className="space-y-2 p-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {shelf.state === 'expired' ? (
                          <ShieldAlert className="h-4 w-4 text-[var(--color-critical)]" aria-hidden="true" />
                        ) : shelf.state === 'critical' || shelf.state === 'warning' ? (
                          <AlertTriangle className="h-4 w-4 text-[var(--color-warning)]" aria-hidden="true" />
                        ) : shelf.state === 'healthy' ? (
                          <CheckCircle2 className="h-4 w-4 text-[var(--color-success)]" aria-hidden="true" />
                        ) : (
                          <Clock className="h-4 w-4 text-[var(--color-text-muted)]" aria-hidden="true" />
                        )}
                        <span className="font-medium text-[var(--color-text)]">{row.product_name}</span>
                        <Badge variant={badgeVariant(shelf.state)}>
                          {formatDaysLabel(
                            shelf.daysRemaining,
                            t('shelfLife.expiredTag'),
                            (n) => t('shelfLife.daysLeft', { count: n }),
                          )}
                        </Badge>
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                        {formatBatchMeta(row.sku, row.batch_number, row.warehouse_name, row.location_code)}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/requests?tab=shortage`}
                        className="rounded-md border border-[var(--color-border)] px-2.5 py-1 text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                      >
                        {t('shelfLife.raiseToken')}
                      </Link>
                      <Link
                        to={`/stock?tab=items&drawer=product:${row.product_id}`}
                        className="rounded-md bg-[var(--color-primary)] px-2.5 py-1 text-xs font-medium text-white hover:opacity-90"
                      >
                        {t('shelfLife.inspect')}
                      </Link>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--color-surface-muted)]">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          shelf.state === 'expired' || shelf.state === 'critical'
                            ? 'bg-[var(--color-critical)]'
                            : shelf.state === 'warning' || shelf.state === 'soon'
                              ? 'bg-[var(--color-warning)]'
                              : 'bg-[var(--color-success)]',
                        )}
                        style={{ width: `${Math.max(4, Math.min(100, barPct))}%` }}
                      />
                    </div>
                    <span className="shrink-0 text-xs font-medium text-[var(--color-text-muted)]">
                      {t(shelf.recommendedActionKey)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
