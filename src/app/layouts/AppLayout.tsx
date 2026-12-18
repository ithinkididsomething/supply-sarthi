import {
  BarChart3,
  Bell,
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Globe,
  HelpCircle,
  Home,
  Info,
  Keyboard,
  LogOut,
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
import { useWarehouseScope, WarehouseScopeProvider } from '@/app/WarehouseScopeProvider';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { DemoControlsBar } from '@/components/demo/DemoControlsBar';
import { EntityDrawersHost } from '@/components/drawer/EntityDrawers';
import { CommandPalette } from '@/components/navigation/CommandPalette';
import { Dialog } from '@/components/ui/Dialog';
import { IncomingHandoffHost } from '@/features/capture/handoff/IncomingHandoffPrompt';
import { useOrgRealtimeSync } from '@/hooks/useOrgRealtimeSync';
import {
  getRoleDisplayKey,
  hasAnyPermission,
  type Permission,
  PRIMARY_ROLES,
  type PrimaryRole,
} from '@/lib/permissions';
import { cn } from '@/lib/utils/cn';

interface PrimaryNavItem {
  id: string;
  labelKey: string;
  to: string;
  icon: typeof Home;
  permissions: readonly Permission[];
  end?: boolean;
}

const PRIMARY_NAV: readonly PrimaryNavItem[] = [
  {
    id: 'home',
    labelKey: 'ia.home',
    to: '/',
    icon: Home,
    permissions: ['dashboard:read'],
    end: true,
  },
  {
    id: 'stock',
    labelKey: 'ia.stock',
    to: '/stock',
    icon: Boxes,
    permissions: ['inventory:read', 'warehouse:read'],
  },
  {
    id: 'shipments',
    labelKey: 'ia.shipments',
    to: '/shipments',
    icon: Truck,
    permissions: ['logistics:read'],
  },
  {
    id: 'scan',
    labelKey: 'ia.scan',
    to: '/scan',
    icon: QrCode,
    permissions: ['detections:read', 'inventory:receive'],
  },
  {
    id: 'insights',
    labelKey: 'ia.insights',
    to: '/insights',
    icon: BarChart3,
    permissions: ['reports:read', 'alerts:read'],
  },
  {
    id: 'settings',
    labelKey: 'ia.settings',
    to: '/settings',
    icon: Settings,
    permissions: ['settings:org:write', 'settings:users:read', 'audit:read', 'audit:self'],
  },
];

interface RouteHandle {
  titleKey?: string;
}

function AppLayoutShell() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { activeOrg, activeRole, profile, signOut, isDemoSession, setDemoRole } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { warehouseId, warehouses, setWarehouseId } = useWarehouseScope();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('ss_sidebar_collapsed') === '1';
  });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const realtimeState = useOrgRealtimeSync(activeOrg?.id ?? '');
  const effectiveRealtimeState = isOffline ? 'offline' : realtimeState;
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
  const pageTitleKey = activeHandle?.titleKey ?? 'ia.home';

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
    setUserMenuOpen(false);
    await signOut();
    navigate('/login', { replace: true });
  };

  const visibleNav = PRIMARY_NAV.filter((item) => {
    if (!activeRole) {
      return true;
    }
    return hasAnyPermission(activeRole, item.permissions);
  });

  const renderNavContent = (collapsed: boolean, onNavigate?: () => void) => (
    <>
      <div className="flex h-14 items-center justify-between gap-2 border-b border-slate-800 px-3">
        {!collapsed ? (
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-bold tracking-wide text-white">
              {t('app.name')}
            </span>
            <StatusBadge status="healthy" label={t('status.healthy')} />
          </div>
        ) : (
          <span className="mx-auto text-sm font-bold text-white" title={t('app.name')}>
            {t('app.name').slice(0, 2)}
          </span>
        )}
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
          className="hidden cursor-pointer rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:inline-flex"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {!collapsed ? (
        <div className="border-b border-slate-800 px-4 py-3">
          <div className="truncate text-xs font-medium text-slate-300">
            {activeOrg?.name ?? t('topbar.noOrganization')}
          </div>
          {activeRole ? (
            <div className="mt-1 text-[11px] text-slate-400">{t(getRoleDisplayKey(activeRole))}</div>
          ) : null}
        </div>
      ) : null}

      <nav aria-label={t('nav.openMenu')} className="flex-1 space-y-1.5 overflow-y-auto px-2.5 py-4">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.id}
              to={item.to}
              end={item.end}
              onClick={onNavigate}
              title={collapsed ? t(item.labelKey) : undefined}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  collapsed && 'justify-center px-2',
                  isActive
                    ? 'bg-blue-600/20 text-white ring-1 ring-inset ring-blue-500/40'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!collapsed ? <span className="truncate">{t(item.labelKey)}</span> : null}
            </NavLink>
          );
        })}
      </nav>

      {!collapsed ? (
        <div className="border-t border-slate-800 p-3">
          <NavLink
            to="/help"
            onClick={onNavigate}
            className="flex items-center gap-2 rounded-md px-2.5 py-2 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t('ia.howToFind')}</span>
          </NavLink>
        </div>
      ) : null}
    </>
  );

  return (
    <div className="flex min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">
      <aside
        className={cn(
          'hidden shrink-0 flex-col bg-slate-900 text-slate-100 transition-all duration-150 lg:flex',
          sidebarCollapsed ? 'w-16' : 'w-60',
        )}
      >
        {renderNavContent(sidebarCollapsed)}
      </aside>

      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-[var(--z-modal)] flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 flex-col bg-slate-900 text-slate-100 shadow-xl">
            <button
              type="button"
              aria-label={t('nav.closeMenu')}
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-3 rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            {renderNavContent(false, () => setMobileMenuOpen(false))}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-[var(--z-sticky)] flex h-14 items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 px-3 backdrop-blur-sm sm:px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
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
            {activeOrg ? (
              <span
                role="status"
                aria-label={t('realtime.statusLabel')}
                className={cn(
                  'hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium md:inline-flex',
                  effectiveRealtimeState === 'live'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : effectiveRealtimeState === 'offline'
                      ? 'border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] text-[var(--color-critical)]'
                      : 'border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] text-[var(--color-warning)]',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    effectiveRealtimeState === 'live'
                      ? 'bg-emerald-500'
                      : effectiveRealtimeState === 'offline'
                        ? 'bg-[var(--color-critical)]'
                        : 'bg-[var(--color-warning)]',
                  )}
                />
                <span>{t(`realtime.${effectiveRealtimeState}`)}</span>
              </span>
            ) : null}

            {/* Global Warehouse Switcher */}
            <div className="relative hidden items-center sm:inline-flex">
              <Warehouse
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--color-text-subtle)]"
                aria-hidden="true"
              />
              <select
                aria-label={t('warehouseScope.label')}
                value={warehouseId ?? 'all'}
                onChange={(e) => setWarehouseId(e.target.value === 'all' ? undefined : e.target.value)}
                className="h-9 max-w-[180px] cursor-pointer rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] pl-8 pr-7 text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-border-strong)]"
              >
                <option value="all">{t('warehouseScope.all')}</option>
                {warehouses.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label={t('commandPalette.title')}
              className="hidden h-9 cursor-pointer items-center gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-3 text-sm text-[var(--color-text-muted)] hover:border-[var(--color-border-strong)] md:inline-flex"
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
              className="cursor-pointer rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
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
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--color-border)] px-2 py-1.5 text-xs font-medium text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{i18n.language.toUpperCase()}</span>
            </button>

            <NavLink
              to="/insights?tab=alerts"
              aria-label={t('topbar.notifications')}
              className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
            </NavLink>

            {/* User Menu */}
            <div className="relative">
              <button
                type="button"
                aria-label={t('ia.userMenu')}
                aria-expanded={userMenuOpen}
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--color-border)] px-2 py-1.5 text-xs font-medium text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
              >
                <User className="h-4 w-4" aria-hidden="true" />
                <ChevronDown className="h-3 w-3" aria-hidden="true" />
              </button>

              {userMenuOpen ? (
                <div
                  role="menu"
                  className="absolute right-0 z-[var(--z-dropdown)] mt-1.5 w-56 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5 shadow-[var(--shadow-lg)]"
                >
                  <div className="border-b border-[var(--color-border)] px-2.5 py-2">
                    <div className="truncate text-xs font-semibold text-[var(--color-text)]">
                      {profile?.email ?? t('topbar.profile')}
                    </div>
                    {activeRole ? (
                      <div className="text-[11px] text-[var(--color-text-muted)]">
                        {t(getRoleDisplayKey(activeRole))}
                      </div>
                    ) : null}
                  </div>
                  {isDemoSession && setDemoRole ? (
                    <div className="border-b border-[var(--color-border)] px-2.5 py-2">
                      <label
                        htmlFor="demo-role-switcher"
                        className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]"
                      >
                        {t('auth.demoRoleSwitcher')}
                      </label>
                      <select
                        id="demo-role-switcher"
                        value={activeRole ?? 'admin'}
                        onChange={(e) => {
                          setDemoRole(e.target.value as PrimaryRole);
                          setUserMenuOpen(false);
                        }}
                        className="h-8 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-2 text-xs text-[var(--color-text)]"
                      >
                        {PRIMARY_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {t(getRoleDisplayKey(r))}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/settings');
                    }}
                    className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                  >
                    <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('ia.settings')}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/help');
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                  >
                    <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('ia.howToFind')}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      setShortcutsOpen(true);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                  >
                    <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('shortcuts.title')}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleLogout()}
                    className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-lg border-t border-[var(--color-border)] px-2.5 py-2 text-left text-xs text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)]"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('topbar.logout')}</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <DemoControlsBar />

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
            className="fixed inset-x-0 bottom-0 z-[var(--z-sticky)] grid grid-cols-5 items-center border-t border-[var(--color-border)] bg-[var(--color-surface)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm lg:hidden"
          >
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                cn(
                  'flex min-h-12 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium',
                  isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]',
                )
              }
            >
              <Home className="h-5 w-5" aria-hidden="true" />
              <span className="truncate">{t('ia.home')}</span>
            </NavLink>
            <NavLink
              to="/stock"
              className={({ isActive }) =>
                cn(
                  'flex min-h-12 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium',
                  isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]',
                )
              }
            >
              <Boxes className="h-5 w-5" aria-hidden="true" />
              <span className="truncate">{t('ia.stock')}</span>
            </NavLink>
            <NavLink
              to="/scan"
              className={({ isActive }) =>
                cn(
                  'mx-auto -mt-3 flex h-12 w-12 flex-col items-center justify-center rounded-full bg-[var(--color-primary)] text-white shadow-[var(--shadow-md)]',
                  isActive && 'ring-2 ring-blue-300',
                )
              }
              aria-label={t('ia.scan')}
            >
              <QrCode className="h-5 w-5" aria-hidden="true" />
            </NavLink>
            <NavLink
              to="/shipments"
              className={({ isActive }) =>
                cn(
                  'flex min-h-12 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium',
                  isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]',
                )
              }
            >
              <Truck className="h-5 w-5" aria-hidden="true" />
              <span className="truncate">{t('ia.shipments')}</span>
            </NavLink>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex min-h-12 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium text-[var(--color-text-muted)]"
            >
              <Info className="h-5 w-5" aria-hidden="true" />
              <span className="truncate">{t('nav.more')}</span>
            </button>
          </nav>
        ) : null}
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <EntityDrawersHost />
      <IncomingHandoffHost />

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

export function AppLayout() {
  return (
    <WarehouseScopeProvider>
      <AppLayoutShell />
    </WarehouseScopeProvider>
  );
}
