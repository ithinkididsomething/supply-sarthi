import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, RouterProvider, useLocation } from 'react-router-dom';
import { LoginPage } from '@/app/auth/LoginPage';
import { OnboardingPage } from '@/app/auth/OnboardingPage';
import { ResetPasswordPage } from '@/app/auth/ResetPasswordPage';
import { SignupPage } from '@/app/auth/SignupPage';
import { UnauthorizedPage } from '@/app/auth/UnauthorizedPage';
import { AppLayout } from '@/app/layouts/AppLayout';
import { AuthLayout } from '@/app/layouts/AuthLayout';
import { ProtectedRoute, RoleGuard } from '@/app/RouteGuards';
import { LoadingState } from '@/components/feedback/StateViews';
import { ScanWorkspacePage } from '@/features/capture/ScanWorkspacePage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { InsightsWorkspacePage } from '@/features/insights/InsightsWorkspacePage';
import { ProductDetailPage } from '@/features/products/ProductDetailPage';
import { RequestsWorkspacePage } from '@/features/requests/RequestsWorkspacePage';
import { HelpFindThingsPage } from '@/features/settings/HelpFindThingsPage';
import { SettingsWorkspacePage } from '@/features/settings/SettingsWorkspacePage';
import { ShipmentDetailPage } from '@/features/shipments/ShipmentDetailPage';
import { ShipmentsWorkspacePage } from '@/features/shipments/ShipmentsWorkspacePage';
import { StockWorkspacePage } from '@/features/stock/StockWorkspacePage';

const DriverTripPage = lazy(() =>
  import('@/features/mobile/DriverTripPage').then((m) => ({ default: m.DriverTripPage })),
);
const AiAssistantPage = lazy(() =>
  import('@/features/ai/AiAssistantPage').then((m) => ({ default: m.AiAssistantPage })),
);
const UiKitchenSinkPage = import.meta.env.DEV
  ? lazy(() =>
      import('@/features/dev/UiKitchenSinkPage').then((m) => ({ default: m.UiKitchenSinkPage })),
    )
  : null;

function RedirectWithSearch({ to }: { to: string }) {
  const { search } = useLocation();
  if (!search) {
    return <Navigate to={to} replace />;
  }
  const [basePath, baseQuery] = to.split('?');
  const merged = new URLSearchParams(baseQuery ?? '');
  const incoming = new URLSearchParams(search);
  incoming.forEach((value, key) => {
    if (!merged.has(key)) {
      merged.set(key, value);
    }
  });
  const qs = merged.toString();
  const target = basePath ?? to;
  return <Navigate to={qs ? `${target}?${qs}` : target} replace />;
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
            handle: { titleKey: 'ia.home' },
          },
          {
            path: 'stock',
            element: (
              <RoleGuard permissions={['inventory:read', 'warehouse:read']}>
                <StockWorkspacePage />
              </RoleGuard>
            ),
            handle: { titleKey: 'ia.stock' },
          },
          {
            path: 'shipments',
            element: (
              <RoleGuard permissions={['shipments:read', 'logistics:read']}>
                <ShipmentsWorkspacePage />
              </RoleGuard>
            ),
            handle: { titleKey: 'ia.shipments' },
          },
          {
            path: 'requests',
            element: (
              <RoleGuard permissions={['requests:read']}>
                <RequestsWorkspacePage />
              </RoleGuard>
            ),
            handle: { titleKey: 'requests.title' },
          },
          {
            path: 'scan',
            element: (
              <RoleGuard permissions={['detections:read', 'inventory:receive']}>
                <ScanWorkspacePage />
              </RoleGuard>
            ),
            handle: { titleKey: 'ia.scan' },
          },
          {
            path: 'insights',
            element: (
              <RoleGuard permissions={['reports:read', 'alerts:read']}>
                <InsightsWorkspacePage />
              </RoleGuard>
            ),
            handle: { titleKey: 'ia.insights' },
          },
          {
            path: 'assistant',
            element: (
              <RoleGuard permissions={['ai:read']}>
                <AiAssistantPage />
              </RoleGuard>
            ),
            handle: { titleKey: 'ia.aiAssistant' },
          },
          {
            path: 'settings',
            element: (
              <RoleGuard
                permissions={[
                  'settings:org:write',
                  'settings:users:read',
                  'audit:read',
                  'audit:self',
                  'dashboard:read',
                ]}
              >
                <SettingsWorkspacePage />
              </RoleGuard>
            ),
            handle: { titleKey: 'ia.settings' },
          },
          {
            path: 'help',
            element: <HelpFindThingsPage />,
            handle: { titleKey: 'ia.howToFind' },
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
            path: 'logistics/shipments/:id',
            element: (
              <RoleGuard permissions={['shipments:read', 'logistics:read']}>
                <ShipmentDetailPage />
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.shipments' },
          },
          {
            path: 'm/driver',
            element: (
              <RoleGuard permissions={['shipments:write', 'logistics:write']}>
                <Suspense fallback={<LoadingState />}>
                  <DriverTripPage />
                </Suspense>
              </RoleGuard>
            ),
            handle: { titleKey: 'nav.driverMode' },
          },
          // Legacy URL redirects (100% feature parity & bookmark safety)
          { path: 'inventory/products', element: <Navigate to="/stock?tab=items" replace /> },
          { path: 'inventory/products/detail', element: <Navigate to="/stock?tab=items" replace /> },
          { path: 'inventory/stock', element: <Navigate to="/stock?tab=items" replace /> },
          { path: 'inventory/movements', element: <Navigate to="/stock?tab=movements" replace /> },
          { path: 'inventory/scan', element: <RedirectWithSearch to="/scan" /> },
          { path: 'inventory/detections', element: <Navigate to="/scan?tab=detections" replace /> },
          {
            path: 'warehouse/overview',
            element: <Navigate to="/stock?tab=locations&manage=warehouses" replace />,
          },
          { path: 'warehouse/locations', element: <Navigate to="/stock?tab=locations" replace /> },
          {
            path: 'warehouse/occupancy',
            element: <Navigate to="/stock?tab=locations&view=occupancy" replace />,
          },
          { path: 'logistics/shipments', element: <Navigate to="/shipments?tab=shipments" replace /> },
          {
            path: 'logistics/dispatch',
            element: <Navigate to="/shipments?tab=shipments&status=ready" replace />,
          },
          { path: 'logistics/vehicles', element: <Navigate to="/shipments?tab=vehicles" replace /> },
          { path: 'logistics/tracking', element: <Navigate to="/shipments?tab=map" replace /> },
          { path: 'alerts', element: <Navigate to="/insights?tab=alerts" replace /> },
          { path: 'reports', element: <Navigate to="/insights?tab=inventory" replace /> },
          { path: 'settings/organization', element: <Navigate to="/settings?tab=organization" replace /> },
          { path: 'settings/users', element: <Navigate to="/settings?tab=people" replace /> },
          {
            path: 'settings/roles',
            element: <Navigate to="/settings?tab=people&section=roles" replace />,
          },
          { path: 'settings/preferences', element: <Navigate to="/settings?tab=preferences" replace /> },
          { path: 'about', element: <Navigate to="/settings?tab=about" replace /> },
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
