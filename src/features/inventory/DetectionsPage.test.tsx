import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { AuthContextValue } from '@/app/AuthProvider';
import { DetectionsPage } from '@/features/inventory/DetectionsPage';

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

const approveMock = vi.fn().mockResolvedValue({ id: 'cv-1', status: 'approved' });

vi.mock('@/services/integrations.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/integrations.service')>();
  return {
    ...actual,
    fetchCvEvents: vi.fn(async () => [
      {
        id: 'cv-1',
        organization_id: 'org-1',
        event_id: 'evt-101',
        event_type: 'pallet_count',
        product_id: 'prod-1',
        batch_id: 'batch-1',
        warehouse_id: 'wh-1',
        location_id: 'loc-1',
        quantity: 20,
        direction: 'inbound',
        confidence: 0.72,
        low_confidence_flag: true,
        status: 'pending_review',
        raw_payload: { contract_version: '1.0', boxes: 20 },
        occurred_at: '2026-12-16T00:00:00Z',
        review_note: '',
        linked_movement_id: null,
        created_at: '2026-12-16T00:00:00Z',
      },
    ]),
    approveCvEvent: (...args: Parameters<typeof actual.approveCvEvent>) => approveMock(...args),
  };
});

describe('DetectionsPage', () => {
  it('renders pending CV detection with low-confidence flag and approves it', async () => {
    const user = userEvent.setup();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <DetectionsPage />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByText('pallet_count')).toBeInTheDocument());
    expect(screen.getByText('72% (Low)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Payload' }));
    expect(screen.getByText(/"boxes": 20/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(approveMock).toHaveBeenCalledOnce());
  });
});
