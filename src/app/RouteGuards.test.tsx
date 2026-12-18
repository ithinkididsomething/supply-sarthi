import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { OnboardingPage } from '@/app/auth/OnboardingPage';
import { ProtectedRoute, RoleGuard } from '@/app/RouteGuards';
import type { AuthContextValue } from '@/app/AuthProvider';

const mockUseAuth = vi.fn<() => AuthContextValue>();

vi.mock('@/app/AuthProvider', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/AuthProvider')>();
  return {
    ...actual,
    useAuth: () => mockUseAuth(),
  };
});

function baseAuth(overrides: Partial<AuthContextValue>): AuthContextValue {
  return {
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
    ...overrides,
  };
}

describe('RouteGuards', () => {
  it('redirects unauthenticated users to /login', () => {
    mockUseAuth.mockReturnValue(baseAuth({ user: null }));
    const router = createMemoryRouter(
      [
        {
          element: <ProtectedRoute />,
          children: [{ path: '/', element: <div>Protected</div> }],
        },
        { path: '/login', element: <div>Login Page</div> },
      ],
      { initialEntries: ['/'] },
    );
    render(<RouterProvider router={router} />);
    expect(screen.getByText('Login Page')).toBeInTheDocument();
  });

  it('shows error screen (NOT onboarding) when membership context fetch fails', () => {
    mockUseAuth.mockReturnValue(
      baseAuth({
        user: { id: 'u1' } as AuthContextValue['user'],
        memberships: [],
        contextStatus: 'error',
        contextError: 'Network unreachable',
      }),
    );
    const router = createMemoryRouter(
      [
        {
          element: <ProtectedRoute />,
          children: [{ path: '/', element: <div>Dashboard</div> }],
        },
        { path: '/onboarding', element: <div>Onboarding Page</div> },
      ],
      { initialEntries: ['/'] },
    );
    render(<RouterProvider router={router} />);
    expect(screen.getByText('Could not verify your workspace')).toBeInTheDocument();
    expect(screen.queryByText('Onboarding Page')).not.toBeInTheDocument();
  });

  it('redirects authenticated users with ready status and zero memberships to /onboarding', () => {
    mockUseAuth.mockReturnValue(
      baseAuth({
        user: { id: 'u1' } as AuthContextValue['user'],
        memberships: [],
        contextStatus: 'ready',
      }),
    );
    const router = createMemoryRouter(
      [
        {
          element: <ProtectedRoute />,
          children: [{ path: '/', element: <div>Dashboard</div> }],
        },
        { path: '/onboarding', element: <div>Onboarding Page</div> },
      ],
      { initialEntries: ['/'] },
    );
    render(<RouterProvider router={router} />);
    expect(screen.getByText('Onboarding Page')).toBeInTheDocument();
  });

  it('shows invitation pending notice (NOT onboarding) when user has pending invitations', () => {
    mockUseAuth.mockReturnValue(
      baseAuth({
        user: { id: 'u1' } as AuthContextValue['user'],
        memberships: [],
        pendingInvitations: [
          {
            id: 'inv-1',
            organization_id: 'org-1',
            user_id: 'p1',
            role: 'inventory_staff',
            status: 'invited',
            organization: {
              id: 'org-1',
              name: 'Alpha Hub',
              organization_code: 'alpha',
              created_at: '',
              updated_at: '',
            },
          },
        ],
      }),
    );
    const router = createMemoryRouter(
      [
        {
          element: <ProtectedRoute />,
          children: [{ path: '/', element: <div>Dashboard</div> }],
        },
        { path: '/onboarding', element: <div>Onboarding Page</div> },
      ],
      { initialEntries: ['/'] },
    );
    render(<RouterProvider router={router} />);
    expect(screen.getByText('Invitation pending')).toBeInTheDocument();
    expect(screen.getByText('Alpha Hub')).toBeInTheDocument();
    expect(screen.queryByText('Onboarding Page')).not.toBeInTheDocument();
  });

  it('redirects users with existing memberships from /onboarding to /', () => {
    mockUseAuth.mockReturnValue(
      baseAuth({
        user: { id: 'u1' } as AuthContextValue['user'],
        memberships: [
          {
            id: 'm1',
            organization_id: 'org-1',
            user_id: 'p1',
            role: 'admin',
            status: 'active',
            organization: {
              id: 'org-1',
              name: 'Alpha Hub',
              organization_code: 'alpha',
              created_at: '',
              updated_at: '',
            },
          },
        ],
      }),
    );
    const router = createMemoryRouter(
      [
        { path: '/onboarding', element: <OnboardingPage /> },
        { path: '/', element: <div>Dashboard Home</div> },
      ],
      { initialEntries: ['/onboarding'] },
    );
    render(<RouterProvider router={router} />);
    expect(screen.getByText('Dashboard Home')).toBeInTheDocument();
  });

  it('renders UnauthorizedPage when role lacks required permission', () => {
    mockUseAuth.mockReturnValue(baseAuth({ activeRole: 'viewer' }));
    const router = createMemoryRouter(
      [
        {
          path: '/',
          element: (
            <RoleGuard permissions={['settings:users:write']}>
              <div>Admin Only</div>
            </RoleGuard>
          ),
        },
      ],
      { initialEntries: ['/'] },
    );
    render(<RouterProvider router={router} />);
    expect(screen.getByText('Access restricted')).toBeInTheDocument();
  });
});
