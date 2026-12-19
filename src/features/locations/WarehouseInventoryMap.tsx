import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Boxes,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  Filter,
  Layers,
  MinusCircle,
  Package,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  Ticket,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { useEntityDrawer } from '@/components/drawer/EntityDrawer';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/StateViews';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import {
  buildLocationPath,
  buildWarehouseInventoryMap,
  type MapFilterOptions,
  type MapLocationNode,
  type MapLocationStatus,
} from '@/features/locations/inventoryMapModel';
import { useOrgRealtimeSync } from '@/hooks/useOrgRealtimeSync';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import { cn } from '@/lib/utils/cn';
import { formatDateTime, formatNumber } from '@/lib/utils/formatters';
import { fetchProductConditions, integrationKeys } from '@/services/integrations.service';
import {
  fetchBatches,
  fetchInventoryOverview,
  fetchProducts,
  fetchStockMovementsPage,
  inventoryKeys,
} from '@/services/inventory.service';
import {
  fetchLocationOccupancy,
  fetchLocations,
  fetchWarehouses,
  warehouseKeys,
} from '@/services/warehouse.service';

const STATUS_STYLE: Record<
  MapLocationStatus,
  { border: string; bg: string; text: string; bar: string; icon: typeof CheckCircle2 }
> = {
  green: {
    border: 'border-emerald-500/35',
    bg: 'bg-emerald-500/10',
    text: 'text-emerald-700 dark:text-emerald-300',
    bar: 'bg-emerald-500',
    icon: CheckCircle2,
  },
  yellow: {
    border: 'border-amber-500/40',
    bg: 'bg-amber-500/10',
    text: 'text-amber-700 dark:text-amber-300',
    bar: 'bg-amber-500',
    icon: AlertTriangle,
  },
  red: {
    border: 'border-red-500/45',
    bg: 'bg-red-500/10',
    text: 'text-red-700 dark:text-red-300',
    bar: 'bg-red-500',
    icon: ShieldAlert,
  },
  blue: {
    border: 'border-blue-500/40',
    bg: 'bg-blue-500/10',
    text: 'text-blue-700 dark:text-blue-300',
    bar: 'bg-blue-500',
    icon: ArrowLeftRight,
  },
  grey: {
    border: 'border-[var(--color-border)]',
    bg: 'bg-[var(--color-surface-muted)]/60',
    text: 'text-[var(--color-text-muted)]',
    bar: 'bg-slate-400',
    icon: MinusCircle,
  },
};

function heatmapBg(pct: number): string {
  if (pct <= 0) return 'bg-slate-200/50 dark:bg-slate-800/40';
  if (pct < 40) return 'bg-emerald-500/15';
  if (pct < 75) return 'bg-amber-400/20';
  if (pct < 92) return 'bg-orange-500/25';
  return 'bg-red-500/30';
}

function formatPair(label: string, value: string | number): string {
  return `${label}: ${value}`;
}

function formatPct(value: string): string {
  return `${value}%`;
}

export function WarehouseInventoryMap() {
  const { t, i18n } = useTranslation();
  const { activeOrg, activeRole } = useAuth();
  const { openDrawer } = useEntityDrawer();
  const orgId = activeOrg?.id ?? '';
  const realtimeState = useOrgRealtimeSync(orgId);

  const canReceive = hasPermission(activeRole, 'inventory:receive');
  const canCreateShipment = hasPermission(activeRole, 'shipments:write');
  const canRaiseShortage = hasPermission(activeRole, 'requests:create:shortage');

  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string | null>(null);
  const [selectedParentId, setSelectedParentId] = useState<string | null>(null);
  const [inspectNode, setInspectNode] = useState<MapLocationNode | null>(null);
  const [heatmapMode, setHeatmapMode] = useState(false);
  const [compact, setCompact] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<MapFilterOptions>({
    query: '',
    category: 'all',
    expiryFilter: 'all',
    occupancyFilter: 'all',
    attentionOnly: false,
  });

  const warehousesQuery = useQuery({
    queryKey: warehouseKeys.list(orgId, 1, ''),
    queryFn: () => fetchWarehouses(orgId, 1, 50),
    enabled: Boolean(orgId),
  });
  const locationsQuery = useQuery({
    queryKey: warehouseKeys.locations(orgId),
    queryFn: () => fetchLocations(orgId),
    enabled: Boolean(orgId),
  });
  const occupancyQuery = useQuery({
    queryKey: warehouseKeys.occupancy(orgId),
    queryFn: () => fetchLocationOccupancy(orgId),
    enabled: Boolean(orgId),
  });
  const inventoryQuery = useQuery({
    queryKey: inventoryKeys.overview(orgId, 1, ''),
    queryFn: () => fetchInventoryOverview(orgId, 1, 200),
    enabled: Boolean(orgId),
  });
  const productsQuery = useQuery({
    queryKey: inventoryKeys.products(orgId, 1, ''),
    queryFn: () => fetchProducts(orgId, 1, 200),
    enabled: Boolean(orgId),
  });
  const batchesQuery = useQuery({
    queryKey: inventoryKeys.batches(orgId),
    queryFn: () => fetchBatches(orgId),
    enabled: Boolean(orgId),
  });
  const conditionsQuery = useQuery({
    queryKey: integrationKeys.conditions(orgId),
    queryFn: () => fetchProductConditions(orgId),
    enabled: Boolean(orgId),
  });
  const movementsQuery = useQuery({
    queryKey: inventoryKeys.movements(orgId, 1, null, null),
    queryFn: () =>
      fetchStockMovementsPage({
        orgId,
        page: 1,
        pageSize: 30,
      }),
    enabled: Boolean(orgId && inspectNode),
  });

  const conditionAlertLocationIds = useMemo(() => {
    const set = new Set<string>();
    for (const c of conditionsQuery.data ?? []) {
      if (
        c.location_id &&
        (c.condition === 'damaged' || c.condition === 'quarantined' || c.condition === 'requires_inspection')
      ) {
        set.add(c.location_id);
      }
    }
    return set;
  }, [conditionsQuery.data]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of productsQuery.data?.rows ?? []) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set).sort();
  }, [productsQuery.data?.rows]);

  const summaries = useMemo(
    () =>
      buildWarehouseInventoryMap({
        warehouses: warehousesQuery.data?.rows ?? [],
        locations: locationsQuery.data ?? [],
        occupancy: occupancyQuery.data ?? [],
        inventory: inventoryQuery.data?.rows ?? [],
        products: productsQuery.data?.rows ?? [],
        batches: batchesQuery.data ?? [],
        conditionAlertLocationIds,
        filters,
      }),
    [
      batchesQuery.data,
      conditionAlertLocationIds,
      filters,
      inventoryQuery.data?.rows,
      locationsQuery.data,
      occupancyQuery.data,
      productsQuery.data?.rows,
      warehousesQuery.data?.rows,
    ],
  );

  const selectedSummary = useMemo(
    () => summaries.find((s) => s.warehouse.id === selectedWarehouseId) ?? null,
    [selectedWarehouseId, summaries],
  );

  const activeParentNode = useMemo(
    () => selectedSummary?.allNodes.find((n) => n.location.id === selectedParentId) ?? null,
    [selectedParentId, selectedSummary],
  );

  const breadcrumbChain = useMemo(() => {
    if (!selectedParentId) return [];
    return buildLocationPath(selectedParentId, locationsQuery.data ?? []);
  }, [locationsQuery.data, selectedParentId]);

  const visibleNodes = useMemo(() => {
    if (!selectedSummary) return [];
    const base = activeParentNode ? activeParentNode.children : selectedSummary.rootNodes;
    return base.filter((node) => {
      if (filters.attentionOnly && !node.hasAttention) return false;
      if (filters.occupancyFilter === 'empty' && node.totalOnHand > 0) return false;
      if (filters.occupancyFilter === 'normal' && (node.occupancyPct <= 0 || node.occupancyPct >= 75)) {
        return false;
      }
      if (filters.occupancyFilter === 'high' && (node.occupancyPct < 75 || node.occupancyPct >= 92)) {
        return false;
      }
      if (filters.occupancyFilter === 'critical' && node.occupancyPct < 92) return false;
      return true;
    });
  }, [activeParentNode, filters.attentionOnly, filters.occupancyFilter, selectedSummary]);

  const isLoading =
    warehousesQuery.isLoading || locationsQuery.isLoading || inventoryQuery.isLoading;
  const queryError = warehousesQuery.error ?? locationsQuery.error ?? inventoryQuery.error;

  const lastUpdatedMs = Math.max(
    inventoryQuery.dataUpdatedAt,
    locationsQuery.dataUpdatedAt,
    occupancyQuery.dataUpdatedAt,
  );
  const lastUpdatedLabel =
    lastUpdatedMs > 0 ? formatDateTime(new Date(lastUpdatedMs).toISOString(), i18n.language) : '—';

  const handleRefreshAll = () => {
    void warehousesQuery.refetch();
    void locationsQuery.refetch();
    void occupancyQuery.refetch();
    void inventoryQuery.refetch();
    void productsQuery.refetch();
    void batchesQuery.refetch();
    void conditionsQuery.refetch();
  };

  const inspectPath = useMemo(() => {
    if (!inspectNode) return [];
    return buildLocationPath(inspectNode.location.id, locationsQuery.data ?? []);
  }, [inspectNode, locationsQuery.data]);

  const inspectConditions = useMemo(() => {
    if (!inspectNode) return [];
    return (conditionsQuery.data ?? []).filter((c) => c.location_id === inspectNode.location.id);
  }, [conditionsQuery.data, inspectNode]);

  const inspectMovements = useMemo(() => {
    if (!inspectNode) return [];
    return (movementsQuery.data?.rows ?? []).filter(
      (m) =>
        m.source_location_code === inspectNode.location.location_code ||
        m.destination_location_code === inspectNode.location.location_code,
    );
  }, [inspectNode, movementsQuery.data?.rows]);

  if (isLoading) {
    return <LoadingState />;
  }
  if (queryError) {
    return <ErrorState message={t(mapAppError(queryError).messageKey)} onRetry={handleRefreshAll} />;
  }

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Layers className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                <span>{t('inventoryMap.title')}</span>
              </CardTitle>
              <CardDescription>{t('inventoryMap.description')}</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-2.5 py-1 font-medium text-[var(--color-text-muted)]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{formatPair(t('inventoryMap.lastSynced'), lastUpdatedLabel)}</span>
              </span>
              <Badge variant={realtimeState === 'live' ? 'success' : 'neutral'}>
                {t(`realtime.${realtimeState}`)}
              </Badge>
              <Button
                type="button"
                size="sm"
                variant={heatmapMode ? 'primary' : 'secondary'}
                onClick={() => setHeatmapMode((v) => !v)}
              >
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                {t('inventoryMap.heatmap')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={compact ? 'primary' : 'secondary'}
                onClick={() => setCompact((v) => !v)}
              >
                {compact ? t('inventoryMap.comfortable') : t('inventoryMap.compact')}
              </Button>
              <Button type="button" size="sm" variant="secondary" onClick={handleRefreshAll}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                {t('actions.refresh')}
              </Button>
            </div>
          </div>

          {/* Search & Filter Row */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-[var(--color-text-subtle)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={filters.query}
                onChange={(e) => setFilters((prev) => ({ ...prev, query: e.target.value }))}
                placeholder={t('inventoryMap.searchPlaceholder')}
                aria-label={t('inventoryMap.searchPlaceholder')}
                className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] pr-8 pl-8 text-sm text-[var(--color-text)]"
              />
              {filters.query ? (
                <button
                  type="button"
                  aria-label={t('actions.close')}
                  onClick={() => setFilters((prev) => ({ ...prev, query: '' }))}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <Button
              type="button"
              size="sm"
              variant={filtersOpen ? 'primary' : 'secondary'}
              onClick={() => setFiltersOpen((v) => !v)}
            >
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              {t('inventoryMap.filters')}
            </Button>
            {filters.attentionOnly ||
            filters.category !== 'all' ||
            filters.expiryFilter !== 'all' ||
            filters.occupancyFilter !== 'all' ||
            filters.query ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  setFilters({
                    query: '',
                    category: 'all',
                    expiryFilter: 'all',
                    occupancyFilter: 'all',
                    attentionOnly: false,
                  })
                }
              >
                {t('inventoryMap.clearFilters')}
              </Button>
            ) : null}
          </div>

          {filtersOpen ? (
            <div className="mt-3 grid gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)]/50 p-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-1 text-xs">
                <span className="font-medium text-[var(--color-text-muted)]">
                  {t('inventory.category')}
                </span>
                <select
                  value={filters.category}
                  onChange={(e) => setFilters((prev) => ({ ...prev, category: e.target.value }))}
                  className="h-8 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 text-xs"
                >
                  <option value="all">{t('inventoryMap.allCategories')}</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-[var(--color-text-muted)]">
                  {t('inventoryMap.expiryFilter')}
                </span>
                <select
                  value={filters.expiryFilter}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      expiryFilter: e.target.value as MapFilterOptions['expiryFilter'],
                    }))
                  }
                  className="h-8 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 text-xs"
                >
                  <option value="all">{t('shelfLife.filters.all')}</option>
                  <option value="expired">{t('shelfLife.filters.expired')}</option>
                  <option value="warning">{t('shelfLife.filters.warning')}</option>
                  <option value="healthy">{t('shelfLife.filters.healthy')}</option>
                  <option value="no_expiry">{t('inventoryMap.durableOnly')}</option>
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-[var(--color-text-muted)]">
                  {t('inventoryMap.occupancyFilter')}
                </span>
                <select
                  value={filters.occupancyFilter}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      occupancyFilter: e.target.value as MapFilterOptions['occupancyFilter'],
                    }))
                  }
                  className="h-8 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 text-xs"
                >
                  <option value="all">{t('inventoryMap.occAll')}</option>
                  <option value="empty">{t('inventoryMap.occEmpty')}</option>
                  <option value="normal">{t('inventoryMap.occNormal')}</option>
                  <option value="high">{t('inventoryMap.occHigh')}</option>
                  <option value="critical">{t('inventoryMap.occCritical')}</option>
                </select>
              </label>
              <label className="flex items-end gap-2 pb-1 text-xs font-medium text-[var(--color-text)]">
                <input
                  type="checkbox"
                  checked={filters.attentionOnly}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, attentionOnly: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-[var(--color-border)]"
                />
                <span>{t('inventoryMap.attentionOnly')}</span>
              </label>
            </div>
          ) : null}

          {/* Accessible Color + Icon Legend */}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
            {(['green', 'yellow', 'red', 'blue', 'grey'] as const).map((status) => {
              const Icon = STATUS_STYLE[status].icon;
              return (
                <span
                  key={status}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium',
                    STATUS_STYLE[status].border,
                    STATUS_STYLE[status].bg,
                    STATUS_STYLE[status].text,
                  )}
                >
                  <Icon className="h-3 w-3" aria-hidden="true" />
                  <span>{t(`inventoryMap.legend.${status}`)}</span>
                </span>
              );
            })}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Breadcrumbs */}
          <nav aria-label={t('inventoryMap.breadcrumbLabel')} className="flex flex-wrap items-center gap-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setSelectedWarehouseId(null);
                setSelectedParentId(null);
              }}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 font-medium hover:bg-[var(--color-surface-muted)]',
                !selectedSummary ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]',
              )}
            >
              <Warehouse className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('inventoryMap.allWarehouses')}</span>
            </button>
            {selectedSummary ? (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-[var(--color-text-subtle)]" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => setSelectedParentId(null)}
                  className={cn(
                    'cursor-pointer rounded px-2 py-1 font-medium hover:bg-[var(--color-surface-muted)]',
                    !selectedParentId
                      ? 'text-[var(--color-primary)]'
                      : 'text-[var(--color-text-muted)]',
                  )}
                >
                  {selectedSummary.warehouse.name}
                </button>
              </>
            ) : null}
            {breadcrumbChain.map((node, idx) => (
              <span key={node.id} className="inline-flex items-center gap-1">
                <ChevronRight className="h-3.5 w-3.5 text-[var(--color-text-subtle)]" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => setSelectedParentId(node.id)}
                  className={cn(
                    'cursor-pointer rounded px-2 py-1 font-medium hover:bg-[var(--color-surface-muted)]',
                    idx === breadcrumbChain.length - 1
                      ? 'text-[var(--color-primary)]'
                      : 'text-[var(--color-text-muted)]',
                  )}
                >
                  {node.location_code}
                </button>
              </span>
            ))}
          </nav>

          {/* Level 1: Warehouse Overview Cards */}
          {!selectedSummary ? (
            summaries.length === 0 ? (
              <EmptyState description={t('inventoryMap.noWarehouses')} />
            ) : (
              <div className={cn('grid gap-3', compact ? 'sm:grid-cols-2 lg:grid-cols-4' : 'md:grid-cols-3')}>
                {summaries.map((sum) => {
                  const style = STATUS_STYLE[sum.status];
                  const Icon = style.icon;
                  const hasHit = filters.query.trim().length > 0 && sum.matchedLocations > 0;
                  return (
                    <button
                      key={sum.warehouse.id}
                      type="button"
                      onClick={() => {
                        setSelectedWarehouseId(sum.warehouse.id);
                        setSelectedParentId(null);
                      }}
                      className={cn(
                        'flex cursor-pointer flex-col gap-3 rounded-xl border p-4 text-left transition-all hover:shadow-md',
                        heatmapMode ? heatmapBg(sum.occupancyPct) : style.bg,
                        hasHit
                          ? 'border-[var(--color-primary)] ring-2 ring-[var(--color-primary)]/40'
                          : style.border,
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text)]">
                            <Warehouse className="h-4 w-4 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
                            <span className="truncate">{sum.warehouse.name}</span>
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-[var(--color-text-muted)]">
                            {sum.warehouse.warehouse_code}
                          </div>
                        </div>
                        <Icon className={cn('h-4 w-4 shrink-0', style.text)} aria-hidden="true" />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[var(--color-text-muted)]">
                            {t('inventoryMap.utilization')}
                          </span>
                          <span className="font-semibold text-[var(--color-text)]">
                            {formatPct(formatNumber(sum.occupancyPct, i18n.language))}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                          <div
                            className={cn('h-full rounded-full transition-all', style.bar)}
                            style={{ width: `${Math.min(100, Math.max(0, sum.occupancyPct))}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[var(--color-text-muted)]">
                        <div>{formatPair(t('inventoryMap.occupied'), formatNumber(sum.occupiedCapacity, i18n.language))}</div>
                        <div>{formatPair(t('inventoryMap.available'), formatNumber(sum.availableCapacity, i18n.language))}</div>
                        <div>{formatPair(t('inventoryMap.skus'), formatNumber(sum.skuCount, i18n.language))}</div>
                        <div>{formatPair(t('inventoryMap.locations'), formatNumber(sum.locationCount, i18n.language))}</div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                        <div className="flex flex-wrap gap-1">
                          {sum.attentionCount > 0 ? (
                            <Badge variant="critical">
                              {t('inventoryMap.attentionBadge', { count: sum.attentionCount })}
                            </Badge>
                          ) : null}
                          {hasHit ? (
                            <Badge variant="info">
                              {t('inventoryMap.matchBadge', {
                                locs: sum.matchedLocations,
                                units: sum.matchedUnits,
                              })}
                            </Badge>
                          ) : null}
                        </div>
                        <ArrowRight className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                      </div>
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            /* Level 2+: Zone / Aisle / Rack / Shelf / Bin Interactive Grid */
            visibleNodes.length === 0 ? (
              <EmptyState description={t('inventoryMap.noLocationsMatch')} />
            ) : (
              <div
                className={cn(
                  'grid gap-3',
                  compact
                    ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
                    : 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
                )}
              >
                {visibleNodes.map((node) => {
                  const style = STATUS_STYLE[node.status];
                  const Icon = style.icon;
                  const hasChildren = node.children.length > 0;
                  const isHighlighted = filters.query.trim().length > 0 && node.searchMatched;
                  return (
                    <div
                      key={node.location.id}
                      className={cn(
                        'flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 transition-all',
                        heatmapMode ? heatmapBg(node.occupancyPct) : style.bg,
                        isHighlighted
                          ? 'border-[var(--color-primary)] ring-2 ring-[var(--color-primary)]/45'
                          : style.border,
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-mono text-xs font-bold text-[var(--color-text)]">
                              {node.location.location_code}
                            </span>
                            <Badge variant="neutral">{node.location.location_type}</Badge>
                          </div>
                          <div className="mt-0.5 truncate text-xs text-[var(--color-text-muted)]">
                            {node.location.location_name}
                          </div>
                        </div>
                        <Icon className={cn('h-4 w-4 shrink-0', style.text)} aria-hidden="true" />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[var(--color-text-muted)]">
                            {formatPair(
                              t('inventoryMap.units'),
                              `${formatNumber(node.totalOnHand, i18n.language)} / ${formatNumber(node.capacity, i18n.language)}`,
                            )}
                          </span>
                          <span className="font-semibold text-[var(--color-text)]">
                            {formatPct(formatNumber(node.occupancyPct, i18n.language))}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                          <div
                            className={cn('h-full rounded-full transition-all', style.bar)}
                            style={{ width: `${Math.min(100, Math.max(0, node.occupancyPct))}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1 text-[10px]">
                        <Badge variant="neutral">
                          {formatPair(t('inventoryMap.skus'), node.totalSkuCount)}
                        </Badge>
                        {node.expiredCount > 0 ? (
                          <Badge variant="critical">
                            {t('inventoryMap.expiredBadge', { count: node.expiredCount })}
                          </Badge>
                        ) : null}
                        {node.expiringSoonCount > 0 ? (
                          <Badge variant="warning">
                            {t('inventoryMap.expiringBadge', { count: node.expiringSoonCount })}
                          </Badge>
                        ) : null}
                        {node.conditionAlertCount > 0 ? (
                          <Badge variant="critical">{t('inventoryMap.conditionAlertBadge')}</Badge>
                        ) : null}
                        {node.incomingUnits > 0 ? (
                          <Badge variant="info">
                            {t('inventoryMap.incomingBadge', { count: node.incomingUnits })}
                          </Badge>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => setInspectNode(node)}
                        >
                          <Package className="h-3.5 w-3.5" aria-hidden="true" />
                          {t('inventoryMap.inspectBin')}
                        </Button>
                        {hasChildren ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            onClick={() => setSelectedParentId(node.location.id)}
                          >
                            {t('inventoryMap.drillDown', { count: node.children.length })}
                            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}
        </CardContent>
      </Card>

      {/* Individual Location / Bin Inspector Dialog */}
      <Dialog
        open={Boolean(inspectNode)}
        onClose={() => setInspectNode(null)}
        title={
          inspectNode
            ? `${inspectNode.location.location_code} — ${inspectNode.location.location_name}`
            : ''
        }
        description={
          inspectNode
            ? `${inspectNode.warehouseName} · ${inspectPath.map((p) => p.location_code).join(' → ')}`
            : undefined
        }
      >
        {inspectNode ? (
          <div className="space-y-4 text-sm">
            {/* Capacity & Status Summary */}
            <div className="grid gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)]/50 p-3 text-xs sm:grid-cols-3">
              <div>{formatPair(t('inventoryMap.capacity'), formatNumber(inspectNode.capacity, i18n.language))}</div>
              <div>{formatPair(t('inventoryMap.occupied'), formatNumber(inspectNode.totalOnHand, i18n.language))}</div>
              <div>{formatPair(t('inventoryMap.utilization'), `${formatNumber(inspectNode.occupancyPct, i18n.language)}%`)}</div>
            </div>

            {/* Condition Alerts / Manual Observations */}
            {inspectConditions.length > 0 ? (
              <div className="space-y-1.5 rounded-lg border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)]/40 p-3 text-xs">
                <div className="font-semibold text-[var(--color-text)]">
                  {t('inventoryMap.conditionTitle')}
                </div>
                {inspectConditions.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>{formatPair(c.sku ?? c.product_name ?? '', c.notes || c.condition)}</span>
                    <Badge variant={c.condition === 'normal' ? 'success' : 'critical'}>
                      {c.condition}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--color-text-muted)]">
                {t('inventoryMap.noConditionReading')}
              </p>
            )}

            {/* Stored Products & Batches */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold tracking-wide text-[var(--color-text-muted)] uppercase">
                {t('inventoryMap.storedProducts')}
              </h4>
              {inspectNode.directItems.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[var(--color-border)] p-3 text-center text-xs text-[var(--color-text-muted)]">
                  {t('inventoryMap.emptyBin')}
                </p>
              ) : (
                <div className="max-h-60 divide-y divide-[var(--color-border)] overflow-y-auto rounded-lg border border-[var(--color-border)]">
                  {inspectNode.directItems.map((item) => (
                    <div key={`${item.productId}-${item.batchId}`} className="space-y-1.5 p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setInspectNode(null);
                            openDrawer('product', item.productId);
                          }}
                          className="cursor-pointer font-semibold text-[var(--color-primary)] hover:underline"
                        >
                          {item.productName}
                        </button>
                        <Badge
                          variant={
                            item.shelfLife === 'expired' || item.shelfLife === 'critical'
                              ? 'critical'
                              : item.shelfLife === 'warning' || item.shelfLife === 'soon'
                                ? 'warning'
                                : 'success'
                          }
                        >
                          {item.expiryDate
                            ? formatPair(t('inventory.expiryDate'), item.expiryDate)
                            : t('shelfLife.actions.durable')}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-[var(--color-text-muted)]">
                        <span>{item.sku}</span>
                        <span>{formatPair(t('inventory.batchNumber'), item.batchNumber)}</span>
                        <span>{formatPair(t('inventory.onHand'), item.onHand)}</span>
                        <span>{formatPair(t('inventory.available'), item.available)}</span>
                        {item.reserved > 0 ? (
                          <span>{formatPair(t('inventory.reserved'), item.reserved)}</span>
                        ) : null}
                        {item.incoming > 0 ? (
                          <span>{formatPair(t('inventoryMap.incomingLabel'), item.incoming)}</span>
                        ) : null}
                      </div>
                      {canCreateShipment ? (
                        <div className="pt-1">
                          <Link
                            to={`/shipments?action=new&productId=${encodeURIComponent(item.productId)}`}
                            className="inline-flex items-center gap-1 font-medium text-[var(--color-primary)] hover:underline"
                          >
                            <Truck className="h-3 w-3" aria-hidden="true" />
                            <span>{t('inventoryMap.shipFromHere')}</span>
                          </Link>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Movements at this Location */}
            {inspectMovements.length > 0 ? (
              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold tracking-wide text-[var(--color-text-muted)] uppercase">
                  {t('inventoryMap.recentMovements')}
                </h4>
                <div className="max-h-32 divide-y divide-[var(--color-border)] overflow-y-auto rounded-lg border border-[var(--color-border)] text-xs">
                  {inspectMovements.slice(0, 5).map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-2 px-3 py-2">
                      <span className="truncate">
                        {formatPair(m.product_name, `${m.movement_type} (${m.quantity})`)}
                      </span>
                      <span className="shrink-0 text-[var(--color-text-muted)]">
                        {formatDateTime(m.created_at, i18n.language)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Role-gated Workflow Actions */}
            <div className="flex flex-wrap gap-2 border-t border-[var(--color-border)] pt-3">
              {canReceive ? (
                <Link
                  to="/scan?mode=inbound"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--color-primary)] px-3 text-xs font-medium text-white hover:opacity-90"
                >
                  <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('inventoryMap.receiveHere')}</span>
                </Link>
              ) : null}
              <Link
                to="/stock?tab=movements"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--color-border)] px-3 text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
              >
                <Boxes className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('inventoryMap.viewMovements')}</span>
              </Link>
              {canRaiseShortage ? (
                <Link
                  to="/requests?tab=shortage"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--color-border)] px-3 text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                >
                  <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('inventoryMap.raiseShortage')}</span>
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
