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
import { NavLink, Outlet, useMatches, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { hasAnyPermission, type Permission } from '@/lib/permissions';
import { cn } from '@/lib/utils/cn';

interface NavChild {
  to: string;
  labelKey: string;
  permissions: readonly Permission[];
}

interface NavSection {
  id: string;
  labelKey: string;
  to?: string;
  icon: typeof LayoutDashboard;
  permissions: readonly Permission[];
  children?: NavChild[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    id: 'overview',
    labelKey: 'nav.overview',
    to: '/',
    icon: LayoutDashboard,
    permissions: ['dashboard:read'],
  },
  {
    id: 'inventory',
    labelKey: 'nav.inventory',
    icon: Boxes,
    permissions: ['inventory:read'],
    children: [
      { to: '/inventory/products', labelKey: 'nav.allProducts', permissions: ['inventory:read'] },
      { to: '/inventory/stock', labelKey: 'nav.stockOverview', permissions: ['inventory:read'] },
      { to: '/inventory/movements', labelKey: 'nav.stockMovements', permissions: ['inventory:read'] },
      { to: '/inventory/scan', labelKey: 'nav.cvCapture', permissions: ['inventory:write'] },
      { to: '/inventory/detections', labelKey: 'nav.detections', permissions: ['inventory:read'] },
      {
        to: '/inventory/products/detail',
        labelKey: 'nav.productDetails',
        permissions: ['inventory:read'],
      },
    ],
  },
  {
    id: 'warehouse',
    labelKey: 'nav.warehouse',
    icon: Warehouse,
    permissions: ['warehouse:read'],
    children: [
      {
        to: '/warehouse/overview',
        labelKey: 'nav.warehouseOverview',
        permissions: ['warehouse:read'],
      },
      {
        to: '/warehouse/locations',
        labelKey: 'nav.storageLocations',
        permissions: ['warehouse:read'],
      },
      {
        to: '/warehouse/occupancy',
        labelKey: 'nav.locationOccupancy',
        permissions: ['warehouse:read'],
      },
    ],
  },
  {
    id: 'logistics',
    labelKey: 'nav.logistics',
    icon: Truck,
    permissions: ['logistics:read'],
    children: [
      { to: '/logistics/shipments', labelKey: 'nav.shipments', permissions: ['logistics:read'] },
      {
        to: '/logistics/dispatch',
        labelKey: 'nav.dispatchManagement',
        permissions: ['logistics:write'],
      },
      { to: '/logistics/vehicles', labelKey: 'nav.vehicles', permissions: ['logistics:read'] },
      { to: '/logistics/tracking', labelKey: 'nav.liveTracking', permissions: ['logistics:read'] },
    ],
  },
  {
    id: 'alerts',
    labelKey: 'nav.alerts',
    to: '/alerts',
    icon: AlertTriangle,
    permissions: ['alerts:read'],
  },
  {
    id: 'reports',
    labelKey: 'nav.reports',
    to: '/reports',
    icon: BarChart3,
    permissions: ['reports:read'],
  },
  {
    id: 'settings',
    labelKey: 'nav.settings',
    icon: Settings,
    permissions: ['settings:org:write', 'settings:users:read', 'dashboard:read'],
    children: [
      {
        to: '/settings/organization',
        labelKey: 'nav.organizationSettings',
        permissions: ['settings:org:write'],
      },
      {
        to: '/settings/users',
        labelKey: 'nav.userManagement',
        permissions: ['settings:users:read'],
      },
      {
        to: '/settings/roles',
        labelKey: 'nav.rolesAndPermissions',
        permissions: ['settings:users:read'],
      },
      {
        to: '/settings/preferences',
        labelKey: 'nav.applicationPreferences',
        permissions: ['dashboard:read'],
      },
    ],
  },
];

interface RouteHandle {
  titleKey?: string;
}

export function AppLayout() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { activeOrg, activeRole, profile, signOut } = useAuth();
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

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const visibleSections = NAV_SECTIONS.filter((section) => {
    if (!activeRole) {
      return true;
    }
    return hasAnyPermission(activeRole, section.permissions);
  });

  const renderNavContent = (onNavigate?: () => void) => (
    <nav aria-label={t('app.name')} className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
      {visibleSections.map((section) => {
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

        const visibleChildren =
          section.children?.filter(
            (child) => !activeRole || hasAnyPermission(activeRole, child.permissions),
          ) ?? [];

        if (visibleChildren.length === 0) {
          return null;
        }

        return (
          <div key={section.id} className="space-y-1">
            <div className="flex items-center gap-2 px-3 py-1 text-xs font-semibold tracking-wider text-slate-300 uppercase">
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t(section.labelKey)}</span>
            </div>
            <div className="space-y-0.5 pl-4">
              {visibleChildren.map((child) => (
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
      <aside className="hidden w-64 shrink-0 flex-col bg-[var(--color-primary)] text-[var(--color-primary-foreground)] lg:flex">
        <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
          <span className="text-sm font-bold tracking-wide">{t('app.name')}</span>
          <StatusBadge status="healthy" label={t('status.healthy')} />
        </div>
        {activeOrg ? (
          <div className="border-b border-white/10 px-4 py-2 text-xs text-slate-200">
            <div className="truncate font-medium text-white">{activeOrg.name}</div>
            {activeRole ? <div className="text-slate-300">{t(`roles.${activeRole}`)}</div> : null}
          </div>
        ) : null}
        {renderNavContent()}
      </aside>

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
              title={profile?.email ?? t('topbar.profile')}
              className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
            >
              <User className="h-4 w-4" aria-hidden="true" />
            </NavLink>

            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label={t('topbar.logout')}
              className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
