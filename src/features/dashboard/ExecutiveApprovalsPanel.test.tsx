import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { AuthContextValue } from '@/app/AuthProvider';
import { ToastProvider } from '@/components/ui/Toast';
import { ExecutiveApprovalsPanel } from '@/features/dashboard/ExecutiveApprovalsPanel';
import { DEMO_ORG, setDemoSessionActive } from '@/lib/demo/hackathonData';
import '@/lib/i18n';
import { DEMO_REQUESTS } from '@/services/requests.service';

const authMock: AuthContextValue = {
  session: null,
  user: null,
  profile: { id: 'p-1', full_name: 'Demo Executive', email: 'exec@example.com' } as AuthContextValue['profile'],
  memberships: [],
  pendingInvitations: [],
  disabledMemberships: [],
  activeOrg: DEMO_ORG,
  activeRole: 'admin',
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

describe('ExecutiveApprovalsPanel', () => {
  it('approves a pending token and removes it from the pending queue', async () => {
    setDemoSessionActive(true);
    const originalStatus = DEMO_REQUESTS[0]!.status;
    DEMO_REQUESTS[0]!.status = 'submitted';
    const tokenCode = DEMO_REQUESTS[0]!.token_code;

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MemoryRouter>
            <ExecutiveApprovalsPanel />
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByText(tokenCode)).toBeInTheDocument();
    const approveButtons = screen.getAllByRole('button', { name: /approve/i });
    fireEvent.click(approveButtons[0]!);

    await waitFor(() => {
      expect(DEMO_REQUESTS[0]!.status).toBe('approved');
      expect(screen.queryByText(tokenCode)).not.toBeInTheDocument();
    });

    // Restore fixture status
    DEMO_REQUESTS[0]!.status = originalStatus;
  });
});
