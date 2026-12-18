import { ArrowRight, Boxes, Command, PlusCircle, QrCode, Search, Truck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { Dialog } from '@/components/ui/Dialog';
import { hasAnyPermission, type Permission } from '@/lib/permissions';
import { runGlobalSearch, type GlobalSearchResult } from '@/services/analytics.service';

interface NavTarget {
  labelKey: string;
  to: string;
  permissions: readonly Permission[];
}

const NAV_TARGETS: readonly NavTarget[] = [
  { labelKey: 'ia.home', to: '/', permissions: ['dashboard:read'] },
  { labelKey: 'ia.stock', to: '/stock?tab=items', permissions: ['inventory:read'] },
  { labelKey: 'stockWorkspace.tabs.locations', to: '/stock?tab=locations', permissions: ['warehouse:read'] },
  { labelKey: 'stockWorkspace.tabs.movements', to: '/stock?tab=movements', permissions: ['inventory:read'] },
  { labelKey: 'ia.shipments', to: '/shipments?tab=shipments', permissions: ['logistics:read'] },
  { labelKey: 'shipmentsWorkspace.tabs.vehicles', to: '/shipments?tab=vehicles', permissions: ['logistics:read'] },
  { labelKey: 'shipmentsWorkspace.tabs.map', to: '/shipments?tab=map', permissions: ['logistics:read'] },
  { labelKey: 'ia.scan', to: '/scan', permissions: ['inventory:write'] },
  { labelKey: 'nav.detections', to: '/scan?tab=detections', permissions: ['inventory:read'] },
  { labelKey: 'ia.insights', to: '/insights?tab=inventory', permissions: ['reports:read'] },
  { labelKey: 'nav.alerts', to: '/insights?tab=alerts', permissions: ['alerts:read'] },
  { labelKey: 'nav.driverMode', to: '/m/driver', permissions: ['logistics:write'] },
  { labelKey: 'ia.settings', to: '/settings', permissions: ['dashboard:read'] },
  { labelKey: 'ia.howToFind', to: '/help', permissions: ['dashboard:read'] },
];

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { activeOrg, activeRole } = useAuth();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GlobalSearchResult[]>([]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!open || !activeOrg?.id || trimmed.length < 2) {
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void runGlobalSearch(activeOrg.id, trimmed)
        .then((rows: GlobalSearchResult[]) => {
          if (!cancelled) setResults(rows);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, activeOrg?.id, query]);

  const displayedResults = query.trim().length >= 2 ? results : [];

  const quickActions = useMemo(
    () =>
      [
        {
          label: t('commandPalette.newShipment'),
          to: '/shipments?tab=shipments&action=new',
          icon: Truck,
          permissions: ['logistics:write'] as const,
        },
        {
          label: t('commandPalette.receiveStock'),
          to: '/stock?tab=items&action=receive',
          icon: Boxes,
          permissions: ['inventory:write'] as const,
        },
        {
          label: t('commandPalette.openScanner'),
          to: '/scan',
          icon: QrCode,
          permissions: ['inventory:write'] as const,
        },
      ].filter((a) => !activeRole || hasAnyPermission(activeRole, a.permissions)),
    [activeRole, t],
  );

  const navMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return NAV_TARGETS.filter(
      (n) => !activeRole || hasAnyPermission(activeRole, n.permissions),
    ).filter((n) => !q || t(n.labelKey).toLowerCase().includes(q));
  }, [activeRole, query, t]);

  const handleClose = () => {
    setQuery('');
    setResults([]);
    onClose();
  };

  const go = (to: string) => {
    handleClose();
    navigate(to);
  };

  return (
    <Dialog open={open} onClose={handleClose} title={t('commandPalette.title')}>
      <div className="space-y-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--color-text-subtle)]"
            aria-hidden="true"
          />
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('commandPalette.placeholder')}
            aria-label={t('commandPalette.placeholder')}
            className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-muted)] pr-3 pl-9 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-subtle)] focus:border-[var(--color-primary)] focus:outline-none"
          />
        </div>

        <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
          {displayedResults.length > 0 ? (
            <div>
              <div className="mb-1 text-xs font-semibold tracking-wider text-[var(--color-text-subtle)] uppercase">
                {t('commandPalette.searchResults')}
              </div>
              <div className="space-y-1">
                {displayedResults.map((r) => (
                  <button
                    key={`${r.entity_type}-${r.entity_id}`}
                    type="button"
                    onClick={() => {
                      const target =
                        r.entity_type === 'product'
                          ? `/stock?tab=items&drawer=product:${r.entity_id}`
                          : r.entity_type === 'shipment'
                            ? `/shipments?tab=shipments&drawer=shipment:${r.entity_id}`
                            : r.entity_type === 'location'
                              ? `/stock?tab=locations&drawer=location:${r.entity_id}`
                              : r.route;
                      go(target);
                    }}
                    className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm hover:bg-[var(--color-surface-muted)] cursor-pointer"
                  >
                    <div>
                      <div className="font-medium text-[var(--color-text)]">{r.title}</div>
                      <div className="text-xs text-[var(--color-text-muted)]">{r.subtitle}</div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-[var(--color-text-subtle)]" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {quickActions.length > 0 ? (
            <div>
              <div className="mb-1 text-xs font-semibold tracking-wider text-[var(--color-text-subtle)] uppercase">
                {t('commandPalette.quickActions')}
              </div>
              <div className="space-y-1">
                {quickActions.map((act) => {
                  const Icon = act.icon;
                  return (
                    <button
                      key={act.label}
                      type="button"
                      onClick={() => go(act.to)}
                      className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
                    >
                      <Icon className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                      <span className="flex-1 font-medium">{act.label}</span>
                      <PlusCircle className="h-3.5 w-3.5 text-[var(--color-text-subtle)]" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div>
            <div className="mb-1 text-xs font-semibold tracking-wider text-[var(--color-text-subtle)] uppercase">
              {t('commandPalette.navigation')}
            </div>
            {navMatches.length === 0 && displayedResults.length === 0 ? (
              <p className="py-4 text-center text-sm text-[var(--color-text-muted)]">
                {t('commandPalette.empty')}
              </p>
            ) : (
              <div className="space-y-1">
                {navMatches.slice(0, 8).map((item) => (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => go(item.to)}
                    className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Command className="h-3.5 w-3.5 text-[var(--color-text-subtle)]" aria-hidden="true" />
                      {t(item.labelKey)}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--color-text-subtle)]" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
