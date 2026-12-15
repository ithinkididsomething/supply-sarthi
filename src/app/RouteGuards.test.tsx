import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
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
    activeOrg: null,
    activeRole: null,
    isLoading: false,
    setActiveOrgId: vi.fn(),
    refreshAuthContext: vi.fn().mockResolvedValue(undefined),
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

  it('redirects authenticated users without memberships to /onboarding', () => {
    mockUseAuth.mockReturnValue(
      baseAuth({ user: { id: 'u1' } as AuthContextValue['user'], memberships: [] }),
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
