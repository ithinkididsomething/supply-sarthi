import {
  BarChart3,
  Bell,
  Boxes,
  Check,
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
  Ticket,
  Truck,
  User,
  Warehouse,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet, useLocation, useMatches, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { useTheme } from '@/app/ThemeProvider';
import { useWarehouseScope, WarehouseScopeProvider } from '@/app/WarehouseScopeProvider';
import { DemoControlsBar } from '@/components/demo/DemoControlsBar';
import { EntityDrawersHost } from '@/components/drawer/EntityDrawers';
import { CommandPalette } from '@/components/navigation/CommandPalette';
import { Dialog } from '@/components/ui/Dialog';
import { IncomingHandoffHost } from '@/features/capture/handoff/IncomingHandoffPrompt';
import { useAlertNotifications } from '@/hooks/useAlertNotifications';
import { useDemoDbSync } from '@/hooks/useDemoDbSync';
import { useOrgRealtimeSync } from '@/hooks/useOrgRealtimeSync';
import { APP_LOGO_SRC, APP_NAME } from '@/lib/config/brand';
import {
  getRoleDisplayKey,
  hasAnyPermission,
  type Permission,
  PRIMARY_ROLES,
  type PrimaryRole,
} from '@/lib/permissions';
import { cn } from '@/lib/utils/cn';

function getInitials(label: string | null | undefined, fallback: string): string {
  const clean = (label ?? '').trim();
  if (!clean) return fallback;
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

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
    id: 'requests',
    labelKey: 'requests.navLabel',
    to: '/requests',
    icon: Ticket,
    permissions: ['requests:read'],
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

const WORKSPACE_TAB_LABELS: Record<string, Record<string, string>> = {
  '/stock': {
    items: 'stockWorkspace.tabs.items',
    locations: 'stockWorkspace.tabs.locations',
    movements: 'stockWorkspace.tabs.movements',
  },
  '/shipments': {
    shipments: 'shipmentsWorkspace.tabs.shipments',
    vehicles: 'shipmentsWorkspace.tabs.vehicles',
    map: 'shipmentsWorkspace.tabs.map',
  },
  '/scan': {
    scan: 'nav.cvCapture',
    detections: 'nav.detections',
  },
  '/insights': {
    inventory: 'insightsWorkspace.tabs.inventory',
    shipments: 'insightsWorkspace.tabs.shipments',
    operations: 'insightsWorkspace.tabs.operations',
    alerts: 'insightsWorkspace.tabs.alerts',
  },
  '/settings': {
    organization: 'settingsWorkspace.tabs.organization',
    people: 'settingsWorkspace.tabs.people',
    preferences: 'settingsWorkspace.tabs.preferences',
    about: 'settingsWorkspace.tabs.about',
  },
};

function AppLayoutShell() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    activeOrg,
    activeRole,
    memberships,
    profile,
    setActiveOrgId,
    signOut,
    isDemoSession,
    setDemoRole,
  } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { warehouseId, warehouses, setWarehouseId } = useWarehouseScope();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const orgMenuRef = useRef<HTMLDivElement | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('ss_sidebar_collapsed') === '1';
  });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  useDemoDbSync();
  useAlertNotifications(activeOrg?.id ?? '');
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
  const currentTabParam = new URLSearchParams(location.search).get('tab');
  const workspaceTabMap = WORKSPACE_TAB_LABELS[location.pathname];
  const defaultTabKey = workspaceTabMap ? Object.keys(workspaceTabMap)[0] : undefined;
  const subCrumbKey = workspaceTabMap
    ? workspaceTabMap[currentTabParam ?? defaultTabKey ?? '']
    : undefined;
  const parentCrumb = location.pathname.startsWith('/inventory/products/')
    ? { label: t('ia.stock'), to: '/stock' }
    : location.pathname.startsWith('/logistics/shipments/')
      ? { label: t('ia.shipments'), to: '/shipments' }
      : null;

  useEffect(() => {
    if (!userMenuOpen && !orgMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (userMenuOpen && userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
      if (orgMenuOpen && orgMenuRef.current && !orgMenuRef.current.contains(target)) {
        setOrgMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
        setOrgMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [userMenuOpen, orgMenuOpen]);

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

  useEffect(() => {
    document.title = APP_NAME;
  }, []);

  const visibleNav = PRIMARY_NAV.filter((item) => {
    if (!activeRole) {
      return true;
    }
    return hasAnyPermission(activeRole, item.permissions);
  });

  const displayBrandName = i18n.language === 'hi' ? t('app.name') : APP_NAME;
  const orgDisplayName = activeOrg?.name ?? t('topbar.noOrganization');
  const orgInitials = getInitials(activeOrg?.name ?? profile?.full_name ?? profile?.email, 'SS');
  const systemDotClass =
    effectiveRealtimeState === 'live'
      ? 'bg-emerald-400'
      : effectiveRealtimeState === 'offline'
        ? 'bg-red-400'
        : 'animate-pulse bg-amber-400';
  const systemLabel =
    effectiveRealtimeState === 'live'
      ? t('status.systemHealthy')
      : effectiveRealtimeState === 'offline'
        ? t('status.systemOffline')
        : t('status.systemReconnecting');
  const systemTooltip =
    effectiveRealtimeState === 'live'
      ? t('status.systemHealthyTip')
      : effectiveRealtimeState === 'offline'
        ? t('status.systemOfflineTip')
        : t('status.systemReconnectingTip');

  const renderOrgDropdown = (compact: boolean) => (
    <div ref={orgMenuRef} className={cn('relative border-b border-slate-800', compact ? 'px-2 py-2.5' : 'px-3 py-3')}>
      <button
        type="button"
        aria-expanded={orgMenuOpen}
        aria-haspopup="menu"
        aria-label={t('topbar.switchOrganization')}
        title={
          activeRole ? `${orgDisplayName} · ${t(getRoleDisplayKey(activeRole))}` : orgDisplayName
        }
        onClick={() => setOrgMenuOpen((prev) => !prev)}
        className={cn(
          'flex w-full cursor-pointer items-center rounded-xl border border-slate-700/80 bg-slate-800/60 text-left transition-colors hover:border-slate-600 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400',
          compact ? 'mx-auto h-10 w-10 justify-center p-0' : 'gap-2.5 px-2.5 py-2.5',
        )}
      >
        <span
          aria-hidden="true"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/20 text-xs font-bold tracking-wide text-blue-200 ring-1 ring-inset ring-blue-400/25"
        >
          {orgInitials}
        </span>
        {!compact ? (
          <>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold leading-tight text-slate-50">
                {orgDisplayName}
              </div>
              {activeRole ? (
                <div className="mt-0.5 truncate text-xs leading-tight text-slate-300">
                  {t(getRoleDisplayKey(activeRole))}
                </div>
              ) : null}
            </div>
            <ChevronDown
              className={cn(
                'h-4 w-4 shrink-0 text-slate-300 transition-transform',
                orgMenuOpen && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </>
        ) : null}
      </button>

      {orgMenuOpen ? (
        <div
          role="menu"
          className={cn(
            'absolute top-full z-[var(--z-modal)] mt-1.5 rounded-xl border border-slate-700 bg-slate-900 p-1.5 text-slate-100 shadow-[var(--shadow-lg)]',
            compact ? 'left-2 w-60' : 'inset-x-3',
          )}
        >
          {profile?.email ? (
            <div className="truncate border-b border-slate-800 px-2.5 py-1.5 text-xs text-slate-300">
              {profile.email}
            </div>
          ) : null}
          {memberships.length > 0 ? (
            <div className="py-1">
              <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {t('authContext.organizationsLabel')}
              </div>
              {memberships.map((m) => {
                const isCurrent = m.organization_id === activeOrg?.id;
                const orgName = m.organization?.name ?? t('topbar.noOrganization');
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setActiveOrgId(m.organization_id);
                      setOrgMenuOpen(false);
                    }}
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-slate-800',
                      isCurrent ? 'bg-blue-500/15 text-white' : 'text-slate-200',
                    )}
                  >
                    <span className="truncate" title={orgName}>
                      {orgName}
                    </span>
                    {isCurrent ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-blue-400" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOrgMenuOpen(false);
              navigate('/settings');
            }}
            className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-lg border-t border-slate-800 px-2.5 py-2 text-left text-xs text-slate-200 hover:bg-slate-800 hover:text-white"
          >
            <User className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('topbar.profile')}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOrgMenuOpen(false);
              void handleLogout();
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-red-300 hover:bg-slate-800 hover:text-red-200"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('topbar.logout')}</span>
          </button>
        </div>
      ) : null}
    </div>
  );

  const renderNavContent = (collapsed: boolean, onNavigate?: () => void) => (
    <>
      {/* Row 1: Brand */}
      {collapsed ? (
        <div className="flex flex-col items-center gap-2 border-b border-slate-800 px-2 py-3">
          <div className="relative" title={`${APP_NAME} — ${systemTooltip}`}>
            <img
              src={APP_LOGO_SRC}
              alt={APP_NAME}
              width={32}
              height={32}
              className="h-8 w-8 rounded-lg bg-white object-contain shadow-xs ring-1 ring-white/15"
            />
            <span
              aria-hidden="true"
              className={cn(
                'absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-slate-900',
                systemDotClass,
              )}
            />
          </div>
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={t('nav.expandSidebar')}
            title={t('nav.expandSidebar')}
            className="hidden cursor-pointer rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white lg:inline-flex"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div
          className={cn(
            'flex h-16 items-center justify-between gap-2 border-b border-slate-800 px-3.5',
            onNavigate && 'pr-12',
          )}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src={APP_LOGO_SRC}
              alt={APP_NAME}
              width={32}
              height={32}
              className="h-8 w-8 shrink-0 rounded-lg bg-white object-contain shadow-xs ring-1 ring-white/15"
            />
            <span className="whitespace-nowrap text-base font-bold tracking-tight text-white">
              {displayBrandName}
            </span>
          </div>
          {!onNavigate ? (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={t('nav.collapseSidebar')}
              title={t('nav.collapseSidebar')}
              className="hidden shrink-0 cursor-pointer rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white lg:inline-flex"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      )}

      {/* Row 2: Org / User Dropdown Card */}
      {renderOrgDropdown(collapsed)}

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
                  'flex items-center gap-3 rounded-r-lg border-l-[3px] px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-blue-400',
                  collapsed && 'justify-center rounded-lg border-l-0 px-2',
                  isActive
                    ? 'border-blue-400 bg-blue-500/15 text-white'
                    : 'border-transparent text-slate-300 hover:bg-slate-800 hover:text-white',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!collapsed ? <span className="truncate">{t(item.labelKey)}</span> : null}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom footer: Help + System status */}
      <div className="space-y-1 border-t border-slate-800 p-3">
        {!collapsed ? (
          <>
            <div
              role="status"
              title={systemTooltip}
              className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-slate-200"
            >
              <span
                aria-hidden="true"
                className={cn('h-2 w-2 shrink-0 rounded-full', systemDotClass)}
              />
              <span className="truncate">{systemLabel}</span>
            </div>
            <NavLink
              to="/help"
              onClick={onNavigate}
              className="flex items-center gap-2 rounded-md px-2.5 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{t('ia.howToFind')}</span>
            </NavLink>
          </>
        ) : (
          <div className="flex justify-center py-1" title={`${systemLabel} — ${systemTooltip}`}>
            <span
              aria-label={systemLabel}
              className={cn('h-2.5 w-2.5 rounded-full', systemDotClass)}
            />
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">
      <aside
        className={cn(
          'hidden shrink-0 flex-col bg-slate-900 text-slate-100 transition-all duration-150 lg:flex',
          sidebarCollapsed ? 'w-16' : 'w-64',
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
            <nav
              aria-label={t('nav.breadcrumbs')}
              className="flex min-w-0 items-center gap-1.5 text-sm"
            >
              {parentCrumb ? (
                <>
                  <NavLink
                    to={parentCrumb.to}
                    className="truncate text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:underline"
                  >
                    {parentCrumb.label}
                  </NavLink>
                  <ChevronRight
                    className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-subtle)]"
                    aria-hidden="true"
                  />
                  <span className="truncate font-semibold text-[var(--color-text)]">
                    {t(pageTitleKey)}
                  </span>
                </>
              ) : subCrumbKey ? (
                <>
                  <span className="truncate text-[var(--color-text-muted)]">{t(pageTitleKey)}</span>
                  <ChevronRight
                    className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-subtle)]"
                    aria-hidden="true"
                  />
                  <span className="truncate font-semibold text-[var(--color-text)]">
                    {t(subCrumbKey)}
                  </span>
                </>
              ) : (
                <span className="truncate font-semibold text-[var(--color-text)]">
                  {t(pageTitleKey)}
                </span>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {activeOrg ? (
              <span
                role="status"
                aria-label={`${t('realtime.statusLabel')}: ${t(`realtime.${effectiveRealtimeState}`)}`}
                title={t(`realtime.${effectiveRealtimeState}Hint`)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-medium sm:px-2.5',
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
                        : 'animate-pulse bg-[var(--color-warning)]',
                  )}
                />
                <span className="hidden sm:inline">{t(`realtime.${effectiveRealtimeState}`)}</span>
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

            <NavLink
              to="/insights?tab=alerts"
              aria-label={t('topbar.notifications')}
              className="rounded-md p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
            </NavLink>

            {/* User Menu */}
            <div ref={userMenuRef} className="relative">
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
                  className="absolute right-0 z-[var(--z-modal)] mt-1.5 w-60 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5 shadow-[var(--shadow-lg)]"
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
                    onClick={toggleTheme}
                    className="mt-1 flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                  >
                    <span className="inline-flex items-center gap-2">
                      {resolvedTheme === 'dark' ? (
                        <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{t('theme.toggle')}</span>
                    </span>
                    <span className="text-[11px] text-[var(--color-text-subtle)]">
                      {resolvedTheme === 'dark' ? t('theme.dark') : t('theme.light')}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    aria-label={t('topbar.language')}
                    onClick={toggleLanguage}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('topbar.language')}</span>
                    </span>
                    <span className="text-[11px] font-medium text-[var(--color-text-subtle)]">
                      {i18n.language.toUpperCase()}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/settings');
                    }}
                    className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-lg border-t border-[var(--color-border)] px-2.5 py-2 text-left text-xs text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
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
