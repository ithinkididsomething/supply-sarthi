import {
  AlertTriangle,
  BarChart3,
  Bell,
  Boxes,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  Truck,
  User,
  Warehouse,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet, useMatches } from 'react-router-dom';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { cn } from '@/lib/utils/cn';

interface NavChild {
  to: string;
  labelKey: string;
}

interface NavSection {
  id: string;
  labelKey: string;
  to?: string;
  icon: typeof LayoutDashboard;
  children?: NavChild[];
}

const NAV_SECTIONS: NavSection[] = [
  { id: 'overview', labelKey: 'nav.overview', to: '/', icon: LayoutDashboard },
  {
    id: 'inventory',
    labelKey: 'nav.inventory',
    icon: Boxes,
    children: [
      { to: '/inventory/products', labelKey: 'nav.allProducts' },
      { to: '/inventory/stock', labelKey: 'nav.stockOverview' },
      { to: '/inventory/movements', labelKey: 'nav.stockMovements' },
      { to: '/inventory/products/detail', labelKey: 'nav.productDetails' },
    ],
  },
  {
    id: 'warehouse',
    labelKey: 'nav.warehouse',
    icon: Warehouse,
    children: [
      { to: '/warehouse/overview', labelKey: 'nav.warehouseOverview' },
      { to: '/warehouse/locations', labelKey: 'nav.storageLocations' },
      { to: '/warehouse/occupancy', labelKey: 'nav.locationOccupancy' },
    ],
  },
  {
    id: 'logistics',
    labelKey: 'nav.logistics',
    icon: Truck,
    children: [
      { to: '/logistics/shipments', labelKey: 'nav.shipments' },
      { to: '/logistics/dispatch', labelKey: 'nav.dispatchManagement' },
      { to: '/logistics/vehicles', labelKey: 'nav.vehicles' },
      { to: '/logistics/tracking', labelKey: 'nav.liveTracking' },
    ],
  },
  { id: 'alerts', labelKey: 'nav.alerts', to: '/alerts', icon: AlertTriangle },
  { id: 'reports', labelKey: 'nav.reports', to: '/reports', icon: BarChart3 },
  {
    id: 'settings',
    labelKey: 'nav.settings',
    icon: Settings,
    children: [
      { to: '/settings/organization', labelKey: 'nav.organizationSettings' },
      { to: '/settings/users', labelKey: 'nav.userManagement' },
      { to: '/settings/roles', labelKey: 'nav.rolesAndPermissions' },
      { to: '/settings/preferences', labelKey: 'nav.applicationPreferences' },
    ],
  },
];

interface RouteHandle {
  titleKey?: string;
}

export function AppLayout() {
  const { t, i18n } = useTranslation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const matches = useMatches();
  const activeHandle = [...matches]
    .reverse()
    .map((m) => m.handle as RouteHandle | undefined)
    .find((h) => h?.titleKey);
  const pageTitleKey = activeHandle?.titleKey ?? 'nav.overview';

  const toggleLanguage = () => {
    const nextLang = i18n.language === 'hi' ? 'en' : 'hi';
    void i18n.changeLanguage(nextLang);
  };

  const renderNavContent = (onNavigate?: () => void) => (
    <nav aria-label={t('app.name')} className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
      {NAV_SECTIONS.map((section) => {
        const Icon = section.icon;
        if (section.to) {
          return (
            <NavLink
              key={section.id}
              to={section.to}
              end={section.to === '/'}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-white/15 text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t(section.labelKey)}</span>
            </NavLink>
          );
        }

        return (
          <div key={section.id} className="space-y-1">
            <div className="flex items-center gap-2 px-3 py-1 text-xs font-semibold tracking-wider text-slate-300 uppercase">
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t(section.labelKey)}</span>
            </div>
            <div className="space-y-0.5 pl-4">
              {section.children?.map((child) => (
                <NavLink
                  key={child.to}
                  to={child.to}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'block rounded-md px-3 py-1.5 text-sm transition-colors',
                      isActive
                        ? 'bg-white/15 font-medium text-white'
                        : 'text-slate-200 hover:bg-white/10 hover:text-white',
                    )
                  }
                >
                  {t(child.labelKey)}
                </NavLink>
              ))}
            </div>
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col bg-[var(--color-primary)] text-[var(--color-primary-foreground)] lg:flex">
        <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
          <span className="text-sm font-bold tracking-wide">{t('app.name')}</span>
          <StatusBadge status="healthy" label={t('status.healthy')} />
        </div>
        {renderNavContent()}
      </aside>

      {/* Mobile sheet drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[var(--color-primary)] text-[var(--color-primary-foreground)] shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
              <span className="text-sm font-bold tracking-wide">{t('app.name')}</span>
              <button
                type="button"
                aria-label={t('nav.closeMenu')}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md p-1.5 text-slate-200 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {renderNavContent(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      ) : null}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-4 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label={t('nav.openMenu')}
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <h1 className="truncate text-base font-semibold text-[var(--color-text)]">
              {t(pageTitleKey)}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative hidden md:block">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-[var(--color-text-subtle)]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label={t('topbar.searchPlaceholder')}
                placeholder={t('topbar.searchPlaceholder')}
                className="h-9 w-64 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] pr-3 pl-8 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-subtle)] focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={toggleLanguage}
              aria-label={t('topbar.language')}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{i18n.language.toUpperCase()}</span>
            </button>

            <button
              type="button"
              aria-label={t('topbar.notifications')}
              className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
            </button>

            <NavLink
              to="/settings/preferences"
              aria-label={t('topbar.accountSettings')}
              className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
            >
              <User className="h-4 w-4" aria-hidden="true" />
            </NavLink>

            <NavLink
              to="/login"
              aria-label={t('topbar.logout')}
              className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </NavLink>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
