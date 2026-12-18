import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { LoginPage } from '@/app/auth/LoginPage';
import { OnboardingPage } from '@/app/auth/OnboardingPage';
import { ProtectedRoute } from '@/app/RouteGuards';
import type { AuthContextValue } from '@/app/AuthProvider';

const signInMock = vi.fn().mockResolvedValue({ id: 'u1' });
const resendConfirmationMock = vi.fn().mockResolvedValue(undefined);
const createOrgMock = vi.fn().mockResolvedValue({ id: 'org-1', name: 'Alpha', organization_code: 'alpha' });

vi.mock('@/services/auth.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/auth.service')>();
  return {
    ...actual,
    signInWithPassword: (...args: Parameters<typeof actual.signInWithPassword>) =>
      signInMock(...args),
    resendConfirmationEmail: (...args: Parameters<typeof actual.resendConfirmationEmail>) =>
      resendConfirmationMock(...args),
  };
});

vi.mock('@/services/organization.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/organization.service')>();
  return {
    ...actual,
    createOrganization: (...args: Parameters<typeof actual.createOrganization>) =>
      createOrgMock(...args),
  };
});

let authState: AuthContextValue = {
  session: null,
  user: null,
  profile: null,
  memberships: [],
  pendingInvitations: [],
  disabledMemberships: [],
  activeOrg: null,
  activeRole: null,
  contextStatus: 'ready',
  contextError: null,
  setActiveOrgId: vi.fn(),
  refreshAuthContext: vi.fn().mockResolvedValue(undefined),
  retryLoadContext: vi.fn().mockResolvedValue(undefined),
  signOut: vi.fn().mockResolvedValue(undefined),
};

vi.mock('@/app/AuthProvider', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/AuthProvider')>();
  return {
    ...actual,
    useAuth: () => authState,
  };
});

describe('Login -> Onboarding -> Dashboard flow', () => {
  it('routes through login and onboarding to dashboard placeholder', async () => {
    const user = userEvent.setup();
    const router = createMemoryRouter(
      [
        { path: '/login', element: <LoginPage /> },
        {
          element: <ProtectedRoute requireOrg={false} />,
          children: [{ path: '/onboarding', element: <OnboardingPage /> }],
        },
        {
          element: <ProtectedRoute requireOrg />,
          children: [{ path: '/', element: <div>Dashboard Placeholder</div> }],
        },
      ],
      { initialEntries: ['/login'] },
    );

    const { rerender } = render(<RouterProvider router={router} />);

    await user.type(screen.getByLabelText(/Email address/i), 'admin@alpha.local');
    await user.type(screen.getByLabelText(/Password/i), 'DemoPass123!');

    // Simulate auth becoming active with zero memberships after signIn
    signInMock.mockImplementationOnce(async () => {
      authState = {
        ...authState,
        user: { id: 'u1' } as AuthContextValue['user'],
        memberships: [],
      };
      return { id: 'u1' };
    });

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    rerender(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByText('Create your organization')).toBeInTheDocument();
    });

    createOrgMock.mockImplementationOnce(async () => {
      authState = {
        ...authState,
        activeOrg: { id: 'org-1', name: 'Alpha', organization_code: 'alpha', created_at: '', updated_at: '' },
        activeRole: 'admin',
        memberships: [
          {
            id: 'm1',
            organization_id: 'org-1',
            user_id: 'p1',
            role: 'admin',
            status: 'active',
            organization: { id: 'org-1', name: 'Alpha', organization_code: 'alpha', created_at: '', updated_at: '' },
          },
        ],
      };
      return { id: 'org-1', name: 'Alpha', organization_code: 'alpha' };
    });

    await user.type(screen.getByLabelText(/Organization name/i), 'Alpha');
    await user.click(screen.getByRole('button', { name: 'Create organization' }));
    rerender(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByText('Dashboard Placeholder')).toBeInTheDocument();
    });
  });

  it('shows clear email-not-confirmed guidance and resends confirmation email', async () => {
    authState = {
      ...authState,
      user: null,
      activeOrg: null,
      activeRole: null,
      memberships: [],
      authCallbackErrorKey: 'errors.linkExpired',
    };
    signInMock.mockRejectedValueOnce({ status: 400, code: 'email_not_confirmed' });
    const user = userEvent.setup();
    const router = createMemoryRouter([{ path: '/login', element: <LoginPage /> }], {
      initialEntries: ['/login'],
    });
    render(<RouterProvider router={router} />);

    expect(
      screen.getByText('That sign-in or confirmation link has expired or was already used.'),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Email address/i), 'demo@example.com');
    await user.type(screen.getByLabelText(/Password/i), 'StrongPass123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() =>
      expect(
        screen.getByText(
          'Please confirm your email address first (check Inbox/Spam) before signing in.',
        ),
      ).toBeInTheDocument(),
    );
    await user.click(screen.getByRole('button', { name: 'Resend confirmation email' }));
    await waitFor(() =>
      expect(resendConfirmationMock).toHaveBeenCalledWith('demo@example.com'),
    );
    expect(
      screen.getByText('Confirmation email sent. Check your inbox and Spam folder.'),
    ).toBeInTheDocument();
  });
});
