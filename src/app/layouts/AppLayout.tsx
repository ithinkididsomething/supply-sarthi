import {
  AlertTriangle,
  BarChart3,
  Bell,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Globe,
  Info,
  Keyboard,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Moon,
  QrCode,
  Search,
  Settings,
  Sun,
  Truck,
  User,
  Warehouse,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet, useMatches, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { useTheme } from '@/app/ThemeProvider';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { CommandPalette } from '@/components/navigation/CommandPalette';
import { Dialog } from '@/components/ui/Dialog';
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
      { to: '/m/driver', labelKey: 'nav.driverMode', permissions: ['logistics:write'] },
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
      {
        to: '/about',
        labelKey: 'nav.about',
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
  const { resolvedTheme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('ss_sidebar_collapsed') === '1';
  });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 1023px)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const onChange = () => setIsMobileViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const matches = useMatches();
  const activeHandle = [...matches]
    .reverse()
    .map((m) => m.handle as RouteHandle | undefined)
    .find((h) => h?.titleKey);
  const pageTitleKey = activeHandle?.titleKey ?? 'nav.overview';

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (
        e.key === '?' &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)
      ) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      window.localStorage.setItem('ss_sidebar_collapsed', next ? '1' : '0');
      return next;
    });
  };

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

  const renderNavContent = (collapsed: boolean, onNavigate?: () => void) => (
    <nav aria-label={t('app.name')} className="flex-1 space-y-4 overflow-y-auto px-2.5 py-4">
      {visibleSections.map((section) => {
        const Icon = section.icon;
        if (section.to) {
          return (
            <NavLink
              key={section.id}
              to={section.to}
              end={section.to === '/'}
              title={collapsed ? t(section.labelKey) : undefined}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  collapsed ? 'justify-center px-2' : null,
                  isActive
                    ? 'bg-white/15 text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!collapsed ? <span>{t(section.labelKey)}</span> : null}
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

        if (collapsed) {
          const first = visibleChildren[0];
          return first ? (
            <NavLink
              key={section.id}
              to={first.to}
              title={t(section.labelKey)}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-center rounded-md px-2 py-2 text-sm transition-colors',
                  isActive
                    ? 'bg-white/15 text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            </NavLink>
          ) : null;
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
      <aside
        className={cn(
          'hidden shrink-0 flex-col bg-[var(--color-sidebar-bg)] text-[var(--color-sidebar-text)] transition-all duration-150 lg:flex',
          sidebarCollapsed ? 'w-16' : 'w-64',
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-white/10 px-3">
          {!sidebarCollapsed ? (
            <span className="truncate text-sm font-bold tracking-wide">{t('app.name')}</span>
          ) : null}
          <div className="flex items-center gap-1.5">
            {!sidebarCollapsed ? <StatusBadge status="healthy" label={t('status.healthy')} /> : null}
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
              className="rounded-md p-1.5 text-slate-200 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
        {activeOrg && !sidebarCollapsed ? (
          <div className="border-b border-white/10 px-4 py-2 text-xs text-slate-200">
            <div className="truncate font-medium text-white">{activeOrg.name}</div>
            {activeRole ? <div className="text-slate-300">{t(`roles.${activeRole}`)}</div> : null}
          </div>
        ) : null}
        {renderNavContent(sidebarCollapsed)}
      </aside>

      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-[var(--z-modal)] flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-900/55"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[var(--color-sidebar-bg)] text-[var(--color-sidebar-text)] shadow-xl">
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
            {renderNavContent(false, () => setMobileMenuOpen(false))}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-[var(--z-sticky)] flex h-14 items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 px-4 backdrop-blur-sm lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label={t('nav.openMenu')}
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <h1 className="truncate text-base font-semibold text-[var(--color-text)]">
              {t(pageTitleKey)}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label={t('commandPalette.title')}
              className="hidden h-9 items-center gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-3 text-sm text-[var(--color-text-muted)] hover:border-[var(--color-border-strong)] md:inline-flex cursor-pointer"
            >
              <Search className="h-4 w-4 text-[var(--color-text-subtle)]" aria-hidden="true" />
              <span>{t('commandPalette.trigger')}</span>
              <kbd className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-1.5 py-0.5 text-[10px] font-medium">
                {t('commandPalette.shortcut')}
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label={t('commandPalette.title')}
              className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] md:hidden"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={t('theme.toggle')}
              title={resolvedTheme === 'dark' ? t('theme.light') : t('theme.dark')}
              className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleLanguage}
              aria-label={t('topbar.language')}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] px-2 py-1.5 text-xs font-medium text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{i18n.language.toUpperCase()}</span>
            </button>

            <NavLink
              to="/alerts"
              aria-label={t('topbar.notifications')}
              className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
            </NavLink>

            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              aria-label={t('shortcuts.title')}
              className="hidden rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] sm:inline-flex cursor-pointer"
            >
              <Keyboard className="h-4 w-4" aria-hidden="true" />
            </button>

            <NavLink
              to="/about"
              aria-label={t('topbar.accountSettings')}
              title={profile?.email ?? t('topbar.profile')}
              className="hidden rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] sm:inline-flex"
            >
              <User className="h-4 w-4" aria-hidden="true" />
            </NavLink>

            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label={t('topbar.logout')}
              className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {isOffline ? (
          <div
            role="status"
            className="flex items-center gap-2 border-b border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-4 py-2 text-xs font-medium text-[var(--color-warning)]"
          >
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('offline.banner')}</span>
          </div>
        ) : null}

        <main className="flex-1 p-4 pb-24 lg:p-6 lg:pb-6">
          <Outlet />
        </main>

        {isMobileViewport ? (
          <nav
            aria-label={t('nav.more')}
            className="fixed inset-x-0 bottom-0 z-[var(--z-sticky)] grid grid-cols-5 border-t border-[var(--color-border)] bg-[var(--color-surface)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm lg:hidden"
          >
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium',
                isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]',
              )
            }
          >
            <LayoutDashboard className="h-5 w-5" aria-hidden="true" />
            <span className="truncate">{t('nav.overview')}</span>
          </NavLink>
          <NavLink
            to="/inventory/scan"
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium',
                isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]',
              )
            }
          >
            <QrCode className="h-5 w-5" aria-hidden="true" />
            <span className="truncate">{t('nav.cvCapture')}</span>
          </NavLink>
          <NavLink
            to="/logistics/shipments"
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium',
                isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]',
              )
            }
          >
            <Truck className="h-5 w-5" aria-hidden="true" />
            <span className="truncate">{t('nav.shipments')}</span>
          </NavLink>
          <NavLink
            to="/logistics/tracking"
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium',
                isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]',
              )
            }
          >
            <MapPin className="h-5 w-5" aria-hidden="true" />
            <span className="truncate">{t('nav.liveTracking')}</span>
          </NavLink>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium text-[var(--color-text-muted)]"
          >
            <Info className="h-5 w-5" aria-hidden="true" />
            <span className="truncate">{t('nav.more')}</span>
          </button>
        </nav>
        ) : null}
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />

      <Dialog
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        title={t('shortcuts.title')}
        description={t('shortcuts.description')}
      >
        <div className="space-y-2.5 text-sm">
          <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2">
            <span className="text-[var(--color-text-muted)]">{t('shortcuts.openPalette')}</span>
            <kbd className="rounded border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-2 py-0.5 text-xs">
              {t('commandPalette.shortcut')}
            </kbd>
          </div>
          <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2">
            <span className="text-[var(--color-text-muted)]">{t('shortcuts.showHelp')}</span>
            <kbd className="rounded border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-2 py-0.5 text-xs">
              {String.fromCharCode(63)}
            </kbd>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[var(--color-text-muted)]">{t('shortcuts.closeModal')}</span>
            <kbd className="rounded border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-2 py-0.5 text-xs">
              {t('actions.close')}
            </kbd>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
