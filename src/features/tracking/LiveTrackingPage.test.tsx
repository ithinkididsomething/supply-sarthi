import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { AuthContextValue } from '@/app/AuthProvider';
import { LiveTrackingPage } from '@/features/tracking/LiveTrackingPage';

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
  activeRole: 'logistics_staff',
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

vi.mock('@/components/maps/BaseMap', () => ({
  BaseMap: ({ children }: { children?: ReactNode }) => <div data-testid="base-map">{children}</div>,
}));

vi.mock('@/components/maps/MapLayers', () => ({
  WarehouseMarker: () => <div data-testid="wh-marker" />,
  VehicleMarker: ({ label, latitude, longitude }: { label: string; latitude: number; longitude: number }) => (
    <div data-testid="vehicle-marker">{`${label}:${latitude},${longitude}`}</div>
  ),
  DestinationMarker: () => <div data-testid="dest-marker" />,
  RoutePolyline: () => <div data-testid="route-line" />,
}));

vi.mock('@/services/tracking.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/tracking.service')>();
  return {
    ...actual,
    fetchCurrentLocations: vi.fn(async () => [
      {
        vehicle_id: 'v-1',
        organization_id: 'org-1',
        shipment_id: null,
        latitude: 22.9676,
        longitude: 76.0534,
        accuracy: 10,
        source: 'simulated',
        recorded_at: new Date().toISOString(),
        received_at: new Date().toISOString(),
      },
    ]),
    fetchTrackingHistory: vi.fn(async () => []),
  };
});

vi.mock('@/services/vehicle.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/vehicle.service')>();
  return {
    ...actual,
    fetchVehicles: vi.fn(async () => ({
      rows: [
        {
          id: 'v-1',
          organization_id: 'org-1',
          vehicle_number: 'MP09-SIM-01',
          vehicle_type: 'Truck',
          capacity: 100,
          operational_status: 'in_transit',
          created_at: '',
          updated_at: '',
        },
      ],
      total: 1,
    })),
  };
});

vi.mock('@/services/warehouse.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/warehouse.service')>();
  return { ...actual, fetchWarehouses: vi.fn(async () => ({ rows: [], total: 0 })) };
});

vi.mock('@/services/shipment.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/shipment.service')>();
  return { ...actual, fetchShipments: vi.fn(async () => ({ rows: [], total: 0 })) };
});

describe('LiveTrackingPage', () => {
  it('renders vehicle marker position and non-dismissable SIMULATED badge', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <LiveTrackingPage />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('vehicle-marker')).toBeInTheDocument());
    expect(screen.getByTestId('vehicle-marker')).toHaveTextContent('MP09-SIM-01:22.9676,76.0534');
    expect(screen.getAllByText('SIMULATED').length).toBeGreaterThan(0);
  });
});
