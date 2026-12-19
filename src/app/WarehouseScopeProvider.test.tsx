import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { AuthContextValue } from '@/app/AuthProvider';
import { useWarehouseScope, WarehouseScopeProvider } from '@/app/WarehouseScopeProvider';
import { DEMO_ORG, setDemoSessionActive } from '@/lib/demo/hackathonData';

const authMock: AuthContextValue = {
  session: null,
  user: null,
  profile: null,
  memberships: [],
  pendingInvitations: [],
  disabledMemberships: [],
  activeOrg: DEMO_ORG,
  activeRole: 'warehouse_manager',
  contextStatus: 'ready',
  contextError: null,
  isDemoSession: true,
  setActiveOrgId: vi.fn(),
  refreshAuthContext: vi.fn().mockResolvedValue(undefined),
  retryLoadContext: vi.fn().mockResolvedValue(undefined),
  signOut: vi.fn().mockResolvedValue(undefined),
};

vi.mock('@/app/AuthProvider', () => ({
  useAuth: () => authMock,
}));

function Probe() {
  const { warehouseId, setWarehouseId } = useWarehouseScope();
  return (
    <div>
      <span data-testid="current">{warehouseId ?? 'all'}</span>
      <button type="button" onClick={() => setWarehouseId('wh-del')}>
        Delhi
      </button>
      <button type="button" onClick={() => setWarehouseId(undefined)}>
        All
      </button>
    </div>
  );
}

describe('WarehouseScopeProvider', () => {
  it('switches from a stored warehouse back to All warehouses without snapping back', async () => {
    setDemoSessionActive(true);
    window.localStorage.setItem(`ss_warehouse_${DEMO_ORG.id}`, 'wh-del');

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/']}>
          <WarehouseScopeProvider>
            <Probe />
          </WarehouseScopeProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('current')).toHaveTextContent('wh-del');

    fireEvent.click(screen.getByRole('button', { name: 'All' }));

    await waitFor(() => {
      expect(screen.getByTestId('current')).toHaveTextContent('all');
      expect(window.localStorage.getItem(`ss_warehouse_${DEMO_ORG.id}`)).toBe('all');
    });
  });
});
