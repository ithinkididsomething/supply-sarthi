import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { HackathonModeProvider, useHackathonMode } from '@/app/HackathonModeProvider';
import { ThemeProvider } from '@/app/ThemeProvider';
import { HackathonDock } from '@/components/hackathon/HackathonDock';
import { ToastProvider } from '@/components/ui/Toast';

vi.mock('@/app/AuthProvider', () => ({
  useAuth: () => ({
    activeOrg: { id: 'org-1', name: 'Demo Org' },
    activeRole: 'admin',
  }),
}));

function Harness() {
  const { enabled, toggle } = useHackathonMode();
  return (
    <div>
      <button type="button" onClick={toggle}>
        {enabled ? 'Disable Demo' : 'Enable Demo'}
      </button>
      <HackathonDock />
    </div>
  );
}

describe('HackathonModeProvider & HackathonDock', () => {
  it('toggles Hackathon Mode, persists in localStorage, and navigates presets', async () => {
    window.localStorage.removeItem('ss_hackathon_mode');
    const user = userEvent.setup();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router = createMemoryRouter(
      [
        { path: '/', element: <Harness /> },
        { path: '/shipments', element: <div data-testid="shipments-route">Shipments Map</div> },
        { path: '/scan', element: <div data-testid="scan-route">Scanner</div> },
      ],
      { initialEntries: ['/'] },
    );

    render(
      <QueryClientProvider client={qc}>
        <ThemeProvider>
          <ToastProvider>
            <HackathonModeProvider>
              <RouterProvider router={router} />
            </HackathonModeProvider>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>,
    );

    expect(screen.queryByText('Hackathon Showcase Deck')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Enable Demo' }));
    expect(screen.getByText('Hackathon Showcase Deck')).toBeInTheDocument();
    expect(window.localStorage.getItem('ss_hackathon_mode')).toBe('1');

    await user.click(screen.getByRole('button', { name: 'Live Fleet Map' }));
    expect(screen.getByTestId('shipments-route')).toBeInTheDocument();
    expect(router.state.location.search).toContain('tab=map');
  });
});
