import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { AuthContextValue } from '@/app/AuthProvider';
import { StockOverviewPage } from '@/features/inventory/StockOverviewPage';
import { StockMovementsPage } from '@/features/movements/StockMovementsPage';
import { ProductsPage } from '@/features/products/ProductsPage';
import { WarehousesPage } from '@/features/warehouse/WarehousesPage';

const authMock: AuthContextValue = {
  session: null,
  user: { id: 'u1' } as AuthContextValue['user'],
  profile: null,
  memberships: [],
  pendingInvitations: [],
  disabledMemberships: [],
  activeOrg: {
    id: 'org-1',
    name: 'Alpha',
    organization_code: 'alpha',
    created_at: '',
    updated_at: '',
  },
  activeRole: 'admin',
  contextStatus: 'ready',
  contextError: null,
  setActiveOrgId: vi.fn(),
  refreshAuthContext: vi.fn().mockResolvedValue(undefined),
  retryLoadContext: vi.fn().mockResolvedValue(undefined),
  signOut: vi.fn().mockResolvedValue(undefined),
};

vi.mock('@/app/AuthProvider', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/AuthProvider')>();
  return { ...actual, useAuth: () => authMock };
});

const warehousesStore = [
  {
    id: 'wh-1',
    organization_id: 'org-1',
    name: 'Main WH',
    warehouse_code: 'WH-1',
    address: 'Indore',
    latitude: 22.7,
    longitude: 75.8,
    status: 'active' as const,
    created_at: '',
    updated_at: '',
  },
];

const productsStore = [
  {
    id: 'prod-1',
    organization_id: 'org-1',
    sku: 'SKU-100',
    name: 'Steel Bolt',
    category: 'Hardware',
    description: '',
    unit_of_measurement: 'box',
    barcode: null,
    image_url: null,
    reorder_level: 10,
    is_active: true,
    created_at: '',
    updated_at: '',
  },
];

const overviewStore = [
  {
    organization_id: 'org-1',
    warehouse_id: 'wh-1',
    warehouse_name: 'Main WH',
    location_id: 'loc-1',
    location_code: 'BIN-1',
    product_id: 'prod-1',
    sku: 'SKU-100',
    product_name: 'Steel Bolt',
    reorder_level: 10,
    batch_id: 'batch-1',
    batch_number: 'B-01',
    expiry_date: null,
    quantity_on_hand: 50,
    quantity_reserved: 0,
    quantity_available: 50,
    quantity_incoming: 0,
  },
];

vi.mock('@/services/warehouse.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/warehouse.service')>();
  return {
    ...actual,
    fetchWarehouses: vi.fn(async () => ({ rows: warehousesStore, total: warehousesStore.length })),
    fetchLocations: vi.fn(async () => [
      { id: 'loc-1', organization_id: 'org-1', warehouse_id: 'wh-1', parent_location_id: null, location_code: 'BIN-1', location_name: 'Bin 1', location_type: 'bin', capacity: 200, status: 'active', created_at: '', updated_at: '' },
      { id: 'loc-2', organization_id: 'org-1', warehouse_id: 'wh-1', parent_location_id: null, location_code: 'BIN-2', location_name: 'Bin 2', location_type: 'bin', capacity: 200, status: 'active', created_at: '', updated_at: '' },
    ]),
  };
});

vi.mock('@/services/inventory.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/inventory.service')>();
  return {
    ...actual,
    fetchProducts: vi.fn(async () => ({ rows: productsStore, total: productsStore.length })),
    fetchBatches: vi.fn(async () => [
      { id: 'batch-1', organization_id: 'org-1', product_id: 'prod-1', batch_number: 'B-01', manufacturing_date: null, expiry_date: null, created_at: '', updated_at: '' },
    ]),
    fetchInventoryOverview: vi.fn(async () => ({ rows: overviewStore, total: overviewStore.length })),
    receiveStock: vi.fn(async () => {
      overviewStore[0]!.quantity_on_hand += 25;
      overviewStore[0]!.quantity_available += 25;
      return { id: 'mov-1' };
    }),
    fetchStockMovementsPage: vi.fn(async () => ({
      rows: [
        {
          id: 'mov-1',
          operation_id: 'op-1',
          product_id: 'prod-1',
          sku: 'SKU-100',
          product_name: 'Steel Bolt',
          batch_id: 'batch-1',
          batch_number: 'B-01',
          quantity: 25,
          movement_type: 'receipt',
          source_location_id: null,
          source_location_code: null,
          destination_location_id: 'loc-1',
          destination_location_code: 'BIN-1',
          reversed_movement_id: null,
          reason: 'PO-1',
          created_at: new Date().toISOString(),
          total_count: 1,
        },
      ],
      total: 1,
    })),
  };
});

describe('Phase 2 UI inventory journey', () => {
  it('navigates warehouse -> products -> receive stock -> movements', async () => {
    const user = userEvent.setup();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router = createMemoryRouter(
      [
        { path: '/warehouses', element: <WarehousesPage /> },
        { path: '/products', element: <ProductsPage /> },
        { path: '/stock', element: <StockOverviewPage /> },
        { path: '/movements', element: <StockMovementsPage /> },
      ],
      { initialEntries: ['/warehouses'] },
    );

    render(
      <QueryClientProvider client={qc}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByText('Main WH')).toBeInTheDocument());

    await router.navigate('/products');
    await waitFor(() => expect(screen.getByText('Steel Bolt')).toBeInTheDocument());

    await router.navigate('/stock');
    await waitFor(() => expect(screen.getByText('BIN-1')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Receive stock' }));
    await user.type(screen.getByLabelText(/Quantity/i), '25');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.getAllByText('75').length).toBeGreaterThan(0));

    await router.navigate('/movements');
    await waitFor(() => expect(screen.getByText('receipt')).toBeInTheDocument());
  });
});
