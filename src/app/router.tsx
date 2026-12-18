import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { LoginPage } from '@/app/auth/LoginPage';
import { OnboardingPage } from '@/app/auth/OnboardingPage';
import { ResetPasswordPage } from '@/app/auth/ResetPasswordPage';
import { SignupPage } from '@/app/auth/SignupPage';
import { UnauthorizedPage } from '@/app/auth/UnauthorizedPage';
import { AppLayout } from '@/app/layouts/AppLayout';
import { AuthLayout } from '@/app/layouts/AuthLayout';
import { ProtectedRoute, RoleGuard } from '@/app/RouteGuards';
import { LoadingState } from '@/components/feedback/StateViews';
import { AlertsPage } from '@/features/alerts/AlertsPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { DetectionsPage } from '@/features/inventory/DetectionsPage';
import { StockOverviewPage } from '@/features/inventory/StockOverviewPage';
import { LocationOccupancyPage } from '@/features/locations/LocationOccupancyPage';
import { LocationsPage } from '@/features/locations/LocationsPage';
import { StockMovementsPage } from '@/features/movements/StockMovementsPage';
import { ProductDetailPage } from '@/features/products/ProductDetailPage';
import { ProductsPage } from '@/features/products/ProductsPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { AboutPage } from '@/features/settings/AboutPage';
import { OrganizationSettingsPage } from '@/features/settings/OrganizationSettingsPage';
import { UserManagementPage } from '@/features/settings/UserManagementPage';
import { ShipmentDetailPage } from '@/features/shipments/ShipmentDetailPage';
import { ShipmentsPage } from '@/features/shipments/ShipmentsPage';
import { LiveTrackingPage } from '@/features/tracking/LiveTrackingPage';
import { VehiclesPage } from '@/features/vehicles/VehiclesPage';
import { WarehousesPage } from '@/features/warehouse/WarehousesPage';

const CvCapturePage = lazy(() =>
  import('@/features/capture/CvCapturePage').then((m) => ({ default: m.CvCapturePage })),
);
const DriverTripPage = lazy(() =>
  import('@/features/mobile/DriverTripPage').then((m) => ({ default: m.DriverTripPage })),
);
const UiKitchenSinkPage = import.meta.env.DEV
  ? lazy(() =>
      import('@/features/dev/UiKitchenSinkPage').then((m) => ({ default: m.UiKitchenSinkPage })),
    )
  : null;

function ModulePlaceholder({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation();
  return (
    <section className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-sm">
      <h2 className="text-base font-semibold text-[var(--color-text)]">{t(titleKey)}</h2>
      <p className="mt-2 text-sm text-[var(--color-text-muted)]">{t('pages.comingSoon')}</p>
    </section>
  );
}

const router = createBrowserRouter([
  {
    element: <ProtectedRoute requireOrg={false} />,
    children: [
      {
        path: '/onboarding',
        element: <AuthLayout />,
        children: [{ index: true, element: <OnboardingPage /> }],
      },
    ],
  },
  {
    element: <ProtectedRoute requireOrg />,
    children: [
      {
        path: '/',
        element: <AppLayout />,
        children: [
          {
            index: true,
            element: <DashboardPage />,
            handle: { titleKey: 'nav.overview' },
          },
          {
            path: 'inventory/products',
            element: (
              <RoleGuard permissions={['inventory:read']}>
                <ProductsPage />
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.allProducts' },
          },
          {
            path: 'inventory/products/:id',
            element: (
              <RoleGuard permissions={['inventory:read']}>
                <ProductDetailPage />
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.productDetails' },
          },
          {
            path: 'inventory/stock',
            element: (
              <RoleGuard permissions={['inventory:read']}>
                <StockOverviewPage />
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.stockOverview' },
          },
          {
            path: 'inventory/movements',
            element: (
              <RoleGuard permissions={['inventory:read']}>
                <StockMovementsPage />
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.stockMovements' },
          },
          {
            path: 'inventory/scan',
            element: (
              <RoleGuard permissions={['inventory:write']}>
                <Suspense fallback={<LoadingState />}>
                  <CvCapturePage />
                </Suspense>
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.cvCapture' },
          },
          {
            path: 'inventory/detections',
            element: (
              <RoleGuard permissions={['inventory:read']}>
                <Suspense fallback={<LoadingState />}>
                  <DetectionsPage />
                </Suspense>
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.detections' },
          },
          {
            path: 'inventory/products/detail',
            element: (
              <RoleGuard permissions={['inventory:read']}>
                <ProductsPage />
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.productDetails' },
          },
          {
            path: 'warehouse/overview',
            element: (
              <RoleGuard permissions={['warehouse:read']}>
                <WarehousesPage />
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.warehouseOverview' },
          },
          {
            path: 'warehouse/locations',
            element: (
              <RoleGuard permissions={['warehouse:read']}>
                <LocationsPage />
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.storageLocations' },
          },
          {
            path: 'warehouse/occupancy',
            element: (
              <RoleGuard permissions={['warehouse:read']}>
                <LocationOccupancyPage />
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.locationOccupancy' },
          },
          {
            path: 'logistics/shipments',
            element: (
              <RoleGuard permissions={['logistics:read']}>
                <ShipmentsPage />
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.shipments' },
          },
          {
            path: 'logistics/shipments/:id',
            element: (
              <RoleGuard permissions={['logistics:read']}>
                <ShipmentDetailPage />
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.shipments' },
          },
          {
            path: 'logistics/dispatch',
            element: (
              <RoleGuard permissions={['logistics:write']}>
                <ShipmentsPage />
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.dispatchManagement' },
          },
          {
            path: 'logistics/vehicles',
            element: (
              <RoleGuard permissions={['logistics:read']}>
                <VehiclesPage />
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.vehicles' },
          },
          {
            path: 'logistics/tracking',
            element: (
              <RoleGuard permissions={['logistics:read']}>
                <Suspense fallback={<LoadingState />}>
                  <LiveTrackingPage />
                </Suspense>
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.liveTracking' },
          },
          {
            path: 'alerts',
            element: (
              <RoleGuard permissions={['alerts:read']}>
                <AlertsPage />
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.alerts' },
          },
          {
            path: 'reports',
            element: (
              <RoleGuard permissions={['reports:read']}>
                <Suspense fallback={<LoadingState />}>
                  <ReportsPage />
                </Suspense>
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.reports' },
          },
          {
            path: 'settings/organization',
            element: (
              <RoleGuard permissions={['settings:org:write']}>
                <OrganizationSettingsPage />
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.organizationSettings' },
          },
          {
            path: 'settings/users',
            element: (
              <RoleGuard permissions={['settings:users:read']}>
                <UserManagementPage />
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.userManagement' },
          },
          {
            path: 'settings/roles',
            element: (
              <RoleGuard permissions={['settings:users:read']}>
                <ModulePlaceholder titleKey="nav.rolesAndPermissions" />
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.rolesAndPermissions' },
          },
          {
            path: 'settings/preferences',
            element: <ModulePlaceholder titleKey="nav.applicationPreferences" />,
            handle: { titleKey: 'nav.applicationPreferences' },
          },
          {
            path: 'm/driver',
            element: (
              <RoleGuard permissions={['logistics:write']}>
                <Suspense fallback={<LoadingState />}>
                  <DriverTripPage />
                </Suspense>
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.driverMode' },
          },
          {
            path: 'about',
            element: <AboutPage />,
            handle: { titleKey: 'nav.about' },
          },
          {
            path: 'unauthorized',
            element: <UnauthorizedPage />,
            handle: { titleKey: 'unauthorized.title' },
          },
          ...(UiKitchenSinkPage
            ? [
                {
                  path: 'dev/ui',
                  element: (
                    <Suspense fallback={<LoadingState />}>
                      <UiKitchenSinkPage />
                    </Suspense>
                  ),
                  handle: { titleKey: 'devUi.title' },
                },
              ]
            : []),
        ],
      },
    ],
  },
  {
    element: <AuthLayout />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/signup', element: <SignupPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
    ],
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
