import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Factory, Ticket, Truck, XCircle } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { EmptyState, LoadingState } from '@/components/feedback/StateViews';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { classifyShelfLife, inferManufacturer } from '@/lib/inventory/shelfLife';
import { formatNumber } from '@/lib/utils/formatters';
import { fetchInventoryOverview, fetchProducts, inventoryKeys } from '@/services/inventory.service';
import {
  fetchOperationalRequests,
  requestKeys,
  updateRequestStatus,
} from '@/services/requests.service';

export function ExecutiveApprovalsPanel() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, profile } = useAuth();
  const { pushToast } = useToast();
  const orgId = activeOrg?.id ?? '';
  const actorName = profile?.full_name || profile?.email || 'Executive';

  const productsQuery = useQuery({
    queryKey: inventoryKeys.products(orgId, 1, ''),
    queryFn: () => fetchProducts(orgId, 1, 100),
    enabled: Boolean(orgId),
  });
  const inventoryQuery = useQuery({
    queryKey: inventoryKeys.overview(orgId, 1, ''),
    queryFn: () => fetchInventoryOverview(orgId, 1, 100),
    enabled: Boolean(orgId),
  });
  const requestsQuery = useQuery({
    queryKey: requestKeys.list(orgId, 'all'),
    queryFn: () => fetchOperationalRequests(orgId, 'all'),
    enabled: Boolean(orgId),
  });

  const manufacturerRows = useMemo(() => {
    const descByProdId = new Map(
      (productsQuery.data?.rows ?? []).map((p) => [p.id, p.description ?? '']),
    );
    const map = new Map<
      string,
      { brand: string; skus: Set<string>; onHand: number; available: number; lowStock: number; expiryAlerts: number }
    >();
    for (const row of inventoryQuery.data?.rows ?? []) {
      const brand = inferManufacturer(row.sku, descByProdId.get(row.product_id));
      const existing = map.get(brand) ?? {
        brand,
        skus: new Set<string>(),
        onHand: 0,
        available: 0,
        lowStock: 0,
        expiryAlerts: 0,
      };
      existing.skus.add(row.sku);
      existing.onHand += row.quantity_on_hand;
      existing.available += row.quantity_available;
      if (row.quantity_available < (row.reorder_level ?? 0)) {
        existing.lowStock += 1;
      }
      const shelf = classifyShelfLife(row.expiry_date);
      if (shelf.state === 'expired' || shelf.state === 'critical' || shelf.state === 'warning') {
        existing.expiryAlerts += 1;
      }
      map.set(brand, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.onHand - a.onHand);
  }, [inventoryQuery.data?.rows, productsQuery.data?.rows]);

  const pendingTokens = useMemo(
    () =>
      (requestsQuery.data ?? []).filter((r) =>
        ['submitted', 'under_review', 'needs_clarification'].includes(r.status),
      ),
    [requestsQuery.data],
  );

  const approveMutation = useMutation({
    mutationFn: (args: { id: string; status: 'approved' | 'rejected'; tokenCode: string }) =>
      updateRequestStatus({
        id: args.id,
        status: args.status,
        actorName,
        comment:
          args.status === 'approved'
            ? 'Approved by Executive'
            : 'Rejected by Executive',
      }),
    onSuccess: async (_d, vars) => {
      queryClient.setQueryData(
        requestKeys.list(orgId, 'all'),
        (prev: typeof requestsQuery.data) =>
          prev ? prev.map((r) => (r.id === vars.id ? { ...r, status: vars.status } : r)) : prev,
      );
      await queryClient.invalidateQueries({ queryKey: requestKeys.all });
      pushToast({
        variant: vars.status === 'approved' ? 'success' : 'warning',
        title:
          vars.status === 'approved'
            ? t('executive.approvedToast', { token: vars.tokenCode })
            : t('executive.rejectedToast', { token: vars.tokenCode }),
      });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: err instanceof Error ? err.message : t('errors.generic'),
      });
    },
  });

  const formatMeta = (parts: Array<string | number | null | undefined>) =>
    parts.filter((p) => p !== null && p !== undefined && String(p) !== '').join(' · ');

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Factory className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{t('executive.manufacturersTitle')}</span>
            </CardTitle>
            <CardDescription>{t('executive.manufacturersDesc')}</CardDescription>
          </div>
          <Link
            to="/stock?tab=items"
            className="text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            {t('roleDashboards.viewAll')}
          </Link>
        </CardHeader>
        <CardContent>
          {inventoryQuery.isLoading ? (
            <LoadingState />
          ) : manufacturerRows.length === 0 ? (
            <EmptyState description={t('executive.noManufacturers')} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--color-border)] text-[var(--color-text-muted)]">
                  <tr>
                    <th className="py-2 pr-3 font-medium">{t('executive.colManufacturer')}</th>
                    <th className="px-2 py-2 text-right font-medium">{t('executive.colSkus')}</th>
                    <th className="px-2 py-2 text-right font-medium">{t('executive.colAvailable')}</th>
                    <th className="py-2 pl-2 text-right font-medium">{t('executive.colAlerts')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {manufacturerRows.map((m) => (
                    <tr key={m.brand}>
                      <td className="py-2.5 pr-3 font-medium text-[var(--color-text)]">{m.brand}</td>
                      <td className="px-2 py-2.5 text-right">{formatNumber(m.skus.size, i18n.language)}</td>
                      <td className="px-2 py-2.5 text-right font-mono">
                        {formatNumber(m.available, i18n.language)}
                      </td>
                      <td className="py-2.5 pl-2 text-right">
                        {m.lowStock + m.expiryAlerts > 0 ? (
                          <Badge variant={m.expiryAlerts > 0 ? 'critical' : 'warning'}>
                            {formatNumber(m.lowStock + m.expiryAlerts, i18n.language)}
                          </Badge>
                        ) : (
                          <Badge variant="success">{t('executive.healthy')}</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Ticket className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{t('executive.pendingApprovalsTitle')}</span>
            </CardTitle>
            <CardDescription>{t('executive.pendingApprovalsDesc')}</CardDescription>
          </div>
          <Link
            to="/requests?tab=approvals"
            className="text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            {t('roleDashboards.viewAll')}
          </Link>
        </CardHeader>
        <CardContent>
          {requestsQuery.isLoading ? (
            <LoadingState />
          ) : pendingTokens.length === 0 ? (
            <EmptyState description={t('executive.noPendingApprovals')} />
          ) : (
            <ul className="divide-y divide-[var(--color-border)] text-sm">
              {pendingTokens.slice(0, 5).map((req) => (
                <li key={req.id} className="space-y-2 py-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-semibold text-[var(--color-primary)]">
                          {req.token_code}
                        </span>
                        <Badge variant={req.priority === 'urgent' ? 'critical' : 'warning'}>
                          {t(`requests.priority.${req.priority}`)}
                        </Badge>
                      </div>
                      <p className="truncate text-xs font-medium text-[var(--color-text)]">{req.title}</p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {formatMeta([req.requested_by_name, req.sku, req.requested_qty])}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        disabled={approveMutation.isPending}
                        onClick={() =>
                          approveMutation.mutate({
                            id: req.id,
                            status: 'approved',
                            tokenCode: req.token_code,
                          })
                        }
                      >
                        <CheckCircle2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                        {t('requests.approve')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={approveMutation.isPending}
                        onClick={() =>
                          approveMutation.mutate({
                            id: req.id,
                            status: 'rejected',
                            tokenCode: req.token_code,
                          })
                        }
                      >
                        <XCircle className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                        {t('requests.reject')}
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--color-border)] pt-3">
            <Link
              to="/shipments?action=new"
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] px-2.5 py-1 text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
            >
              <Truck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('executive.createShipmentFromToken')}</span>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
