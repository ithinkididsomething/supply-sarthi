import { useTranslation } from 'react-i18next';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { AppLayout } from '@/app/layouts/AppLayout';
import { AuthLayout } from '@/app/layouts/AuthLayout';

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
    path: '/',
    element: <AppLayout />,
    children: [
      {
        index: true,
        element: <ModulePlaceholder titleKey="nav.overview" />,
        handle: { titleKey: 'nav.overview' },
      },
      {
        path: 'inventory/products',
        element: <ModulePlaceholder titleKey="nav.allProducts" />,
        handle: { titleKey: 'nav.allProducts' },
      },
      {
        path: 'inventory/stock',
        element: <ModulePlaceholder titleKey="nav.stockOverview" />,
        handle: { titleKey: 'nav.stockOverview' },
      },
      {
        path: 'inventory/movements',
        element: <ModulePlaceholder titleKey="nav.stockMovements" />,
        handle: { titleKey: 'nav.stockMovements' },
      },
      {
        path: 'inventory/products/detail',
        element: <ModulePlaceholder titleKey="nav.productDetails" />,
        handle: { titleKey: 'nav.productDetails' },
      },
      {
        path: 'warehouse/overview',
        element: <ModulePlaceholder titleKey="nav.warehouseOverview" />,
        handle: { titleKey: 'nav.warehouseOverview' },
      },
      {
        path: 'warehouse/locations',
        element: <ModulePlaceholder titleKey="nav.storageLocations" />,
        handle: { titleKey: 'nav.storageLocations' },
      },
      {
        path: 'warehouse/occupancy',
        element: <ModulePlaceholder titleKey="nav.locationOccupancy" />,
        handle: { titleKey: 'nav.locationOccupancy' },
      },
      {
        path: 'logistics/shipments',
        element: <ModulePlaceholder titleKey="nav.shipments" />,
        handle: { titleKey: 'nav.shipments' },
      },
      {
        path: 'logistics/dispatch',
        element: <ModulePlaceholder titleKey="nav.dispatchManagement" />,
        handle: { titleKey: 'nav.dispatchManagement' },
      },
      {
        path: 'logistics/vehicles',
        element: <ModulePlaceholder titleKey="nav.vehicles" />,
        handle: { titleKey: 'nav.vehicles' },
      },
      {
        path: 'logistics/tracking',
        element: <ModulePlaceholder titleKey="nav.liveTracking" />,
        handle: { titleKey: 'nav.liveTracking' },
      },
      {
        path: 'alerts',
        element: <ModulePlaceholder titleKey="nav.alerts" />,
        handle: { titleKey: 'nav.alerts' },
      },
      {
        path: 'reports',
        element: <ModulePlaceholder titleKey="nav.reports" />,
        handle: { titleKey: 'nav.reports' },
      },
      {
        path: 'settings/organization',
        element: <ModulePlaceholder titleKey="nav.organizationSettings" />,
        handle: { titleKey: 'nav.organizationSettings' },
      },
      {
        path: 'settings/users',
        element: <ModulePlaceholder titleKey="nav.userManagement" />,
        handle: { titleKey: 'nav.userManagement' },
      },
      {
        path: 'settings/roles',
        element: <ModulePlaceholder titleKey="nav.rolesAndPermissions" />,
        handle: { titleKey: 'nav.rolesAndPermissions' },
      },
      {
        path: 'settings/preferences',
        element: <ModulePlaceholder titleKey="nav.applicationPreferences" />,
        handle: { titleKey: 'nav.applicationPreferences' },
      },
    ],
  },
  {
    element: <AuthLayout />,
    children: [
      {
        path: '/login',
        element: <ModulePlaceholder titleKey="pages.authTitle" />,
      },
    ],
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
