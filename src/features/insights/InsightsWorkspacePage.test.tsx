import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { InsightsWorkspacePage } from '@/features/insights/InsightsWorkspacePage';

vi.mock('@/app/AuthProvider', () => ({
  useAuth: () => ({
    activeOrg: { id: 'org-1', name: 'Demo Org' },
    activeRole: 'admin',
  }),
}));

vi.mock('@/services/analytics.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/analytics.service')>();
  return {
    ...actual,
    fetchStockByWarehouse: vi.fn(async () => []),
    fetchShipmentStatusCounts: vi.fn(async () => []),
    fetchMovementTrend: vi.fn(async () => []),
    fetchLowStock: vi.fn(async () => []),
    fetchAlerts: vi.fn(async () => []),
  };
});

vi.mock('@/services/inventory.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/inventory.service')>();
  return {
    ...actual,
    fetchBatches: vi.fn(async () => []),
  };
});

vi.mock('@/services/warehouse.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/warehouse.service')>();
  return {
    ...actual,
    fetchWarehouses: vi.fn(async () => ({ rows: [], total: 0 })),
  };
});

describe('InsightsWorkspacePage tabs', () => {
  it('renders distinct headings for Inventory, Shipments, and Operations tabs', async () => {
    const user = userEvent.setup();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router = createMemoryRouter([{ path: '/insights', element: <InsightsWorkspacePage /> }], {
      initialEntries: ['/insights?tab=inventory'],
    });
    render(
      <QueryClientProvider client={qc}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole('heading', { name: 'Inventory by Warehouse' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Shipments' }));
    expect(
      await screen.findByRole('heading', { name: 'Shipments by Status' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Operations' }));
    expect(
      await screen.findByRole('heading', { name: '30-Day Movement Trend' }),
    ).toBeInTheDocument();
  });
});
