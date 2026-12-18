import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { parseDrawerParam } from '@/components/drawer/EntityDrawer';
import { WorkspaceLayout, useWorkspaceTab } from '@/components/layout/WorkspaceLayout';

function TabsHarness() {
  const { activeTab, setActiveTab } = useWorkspaceTab('items', ['items', 'locations', 'movements']);
  return (
    <WorkspaceLayout
      title="Stock"
      tabs={[
        { id: 'items', label: 'Items' },
        { id: 'locations', label: 'Locations' },
        { id: 'movements', label: 'Movements' },
      ]}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      <div data-testid="active-tab">{activeTab}</div>
    </WorkspaceLayout>
  );
}

describe('EntityDrawer & WorkspaceLayout IA helpers', () => {
  it('parses valid drawer URL params and rejects malformed values', () => {
    expect(parseDrawerParam('product:p-123')).toEqual({ type: 'product', id: 'p-123' });
    expect(parseDrawerParam('shipment:s-9')).toEqual({ type: 'shipment', id: 's-9' });
    expect(parseDrawerParam('location:loc-1')).toEqual({ type: 'location', id: 'loc-1' });
    expect(parseDrawerParam('vehicle:v-4')).toEqual({ type: 'vehicle', id: 'v-4' });
    expect(parseDrawerParam('unknown:123')).toBeNull();
    expect(parseDrawerParam('product:')).toBeNull();
    expect(parseDrawerParam(null)).toBeNull();
  });

  it('syncs WorkspaceLayout active tab with URL search params', async () => {
    const user = userEvent.setup();
    const router = createMemoryRouter([{ path: '/stock', element: <TabsHarness /> }], {
      initialEntries: ['/stock?warehouse=wh-1'],
    });
    render(<RouterProvider router={router} />);

    expect(screen.getByTestId('active-tab')).toHaveTextContent('items');
    await user.click(screen.getByRole('tab', { name: 'Locations' }));
    expect(screen.getByTestId('active-tab')).toHaveTextContent('locations');
    expect(router.state.location.search).toContain('tab=locations');
    expect(router.state.location.search).toContain('warehouse=wh-1');
  });
});
