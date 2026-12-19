import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthContextValue } from '@/app/AuthProvider';
import { RoleGuard } from '@/app/RouteGuards';
import { AiAssistantPage } from '@/features/ai/AiAssistantPage';

const mockInvoke = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    functions: {
      invoke: (...args: unknown[]) => mockInvoke(...args),
    },
  },
}));

const mockUseAuth = vi.fn<() => AuthContextValue>();

vi.mock('@/app/AuthProvider', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/AuthProvider')>();
  return {
    ...actual,
    useAuth: () => mockUseAuth(),
  };
});

function makeAuth(role: AuthContextValue['activeRole'] = 'warehouse_manager'): AuthContextValue {
  return {
    session: null,
    user: { id: 'u-1' } as AuthContextValue['user'],
    profile: null,
    memberships: [],
    pendingInvitations: [],
    disabledMemberships: [],
    activeOrg: {
      id: 'org-1',
      name: 'Acme Logistics',
      organization_code: 'ACME',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    activeRole: role,
    contextStatus: 'ready',
    contextError: null,
    setActiveOrgId: vi.fn(),
    refreshAuthContext: vi.fn().mockResolvedValue(undefined),
    retryLoadContext: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    isDemoSession: false,
  };
}

function renderAssistant(role: AuthContextValue['activeRole'] = 'warehouse_manager') {
  mockUseAuth.mockReturnValue(makeAuth(role));
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/assistant']}>
        <Routes>
          <Route
            path="/assistant"
            element={
              <RoleGuard permissions={['ai:read']}>
                <AiAssistantPage />
              </RoleGuard>
            }
          />
          <Route path="/stock" element={<div>Stock Page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AiAssistantPage & useAiAssistant', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders advisory disclaimer and submits Q&A questions to ai-assistant', async () => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        mode: 'qa',
        answer: 'SKU-101 is below reorder level (12 vs 50).',
        tools_used: ['get_low_stock'],
        advisory: true,
        suggested_actions: [{ label_key: 'ai.actions.openStock', route: '/stock' }],
      },
      error: null,
    });

    renderAssistant('inventory_staff');

    expect(
      screen.getByText(/AI-generated, verify before acting/i),
    ).toBeInTheDocument();

    const input = screen.getByLabelText(/Ask a question/i);
    fireEvent.change(input, { target: { value: 'Which products are low on stock?' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith('ai-assistant', {
        body: {
          organization_id: 'org-1',
          mode: 'qa',
          prompt: 'Which products are low on stock?',
        },
      });
    });

    expect(
      await screen.findByText('SKU-101 is below reorder level (12 vs 50).'),
    ).toBeInTheDocument();
    expect(screen.getByText('get_low_stock')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Review in Stock/i })).toHaveAttribute(
      'href',
      '/stock',
    );

    mockInvoke.mockResolvedValueOnce({
      data: {
        mode: 'qa',
        answer: 'Follow-up acknowledged for SKU-101.',
        tools_used: ['get_location_utilization'],
        advisory: true,
        suggested_actions: [{ label_key: 'ai.actions.openStock', route: '/stock?tab=locations' }],
      },
      error: null,
    });

    fireEvent.change(input, { target: { value: 'Which bin has capacity?' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenLastCalledWith('ai-assistant', {
        body: {
          organization_id: 'org-1',
          mode: 'qa',
          prompt: 'Which bin has capacity?',
          history: [
            { role: 'user', text: 'Which products are low on stock?' },
            { role: 'assistant', text: 'SKU-101 is below reorder level (12 vs 50).' },
          ],
        },
      });
    });

    expect(
      await screen.findByText('Follow-up acknowledged for SKU-101.'),
    ).toBeInTheDocument();
  });

  it('loads read-only reorder insights on demand', async () => {
    mockInvoke.mockResolvedValueOnce({
      data: {
        mode: 'reorder_insights',
        answer: 'Recommended reorder: SKU-202 (+40 units).',
        tools_used: ['get_low_stock', 'get_recent_movements'],
        advisory: true,
        suggested_actions: [{ label_key: 'ai.actions.openStock', route: '/stock' }],
      },
      error: null,
    });

    renderAssistant('admin');

    fireEvent.click(screen.getByRole('button', { name: /Generate Insights/i }));

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith('ai-assistant', {
        body: {
          organization_id: 'org-1',
          mode: 'reorder_insights',
        },
      });
    });

    expect(
      await screen.findByText('Recommended reorder: SKU-202 (+40 units).'),
    ).toBeInTheDocument();
  });

  it('extracts detailed Edge Function JSON error while keeping the user prompt visible', async () => {
    mockInvoke.mockResolvedValueOnce({
      data: null,
      error: {
        message: 'Edge Function returned a non-2xx status code',
        context: {
          json: async () => ({ error: 'Gemini API quota reached. Please wait and retry.' }),
        },
      },
    });

    renderAssistant('warehouse_manager');

    const input = screen.getByLabelText(/Ask a question/i);
    fireEvent.change(input, { target: { value: 'Summarize shipments' } });
    fireEvent.submit(input.closest('form')!);

    expect(screen.getByText('Summarize shipments')).toBeInTheDocument();
    expect(
      await screen.findByText('Gemini API quota reached. Please wait and retry.'),
    ).toBeInTheDocument();
  });

  it('blocks unauthorized roles (logistics_staff and viewer) from /assistant', () => {
    const { unmount } = renderAssistant('logistics_staff');
    expect(screen.queryByText(/Supply Sarthi AI Assistant/i)).not.toBeInTheDocument();
    unmount();

    renderAssistant('viewer');
    expect(screen.queryByText(/Supply Sarthi AI Assistant/i)).not.toBeInTheDocument();
  });
});
