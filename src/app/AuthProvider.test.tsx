import type { Session } from '@supabase/supabase-js';
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '@/app/AuthProvider';

const ACTIVE_ORG_STORAGE_KEY = 'supply_sarthi_active_org_id';
const AUTH_CONTEXT_CACHE_KEY = 'supply_sarthi_auth_context_v1:user-1';

const getSessionMock = vi.fn();
const onAuthStateChangeMock = vi.fn();
const fetchMyContextMock = vi.fn();
const authSignOutMock = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: () => getSessionMock(),
      onAuthStateChange: (cb: unknown) => onAuthStateChangeMock(cb),
    },
  },
}));

vi.mock('@/services/auth.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/auth.service')>();
  return {
    ...actual,
    signOut: () => authSignOutMock(),
  };
});

vi.mock('@/services/organization.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/organization.service')>();
  return {
    ...actual,
    fetchMyContext: () => fetchMyContextMock(),
  };
});

function AuthProbe({ onReady }: { onReady?: (ctx: ReturnType<typeof useAuth>) => void }) {
  const auth = useAuth();
  onReady?.(auth);
  return (
    <div>
      <span data-testid="status">{auth.contextStatus}</span>
      <span data-testid="error">{auth.contextError ?? 'none'}</span>
      <span data-testid="user">{auth.user?.id ?? 'none'}</span>
      <span data-testid="profile">{auth.profile?.id ?? 'none'}</span>
      <span data-testid="org">{auth.activeOrg?.id ?? 'none'}</span>
      <span data-testid="memberships">{String(auth.memberships.length)}</span>
    </div>
  );
}

const sampleSession = {
  user: { id: 'user-1' },
} as unknown as Session;

const sampleMembership = {
  id: 'm1',
  organization_id: 'org-1',
  user_id: 'profile-1',
  role: 'admin' as const,
  status: 'active' as const,
  organization: {
    id: 'org-1',
    name: 'Alpha',
    organization_code: 'alpha',
    created_at: '',
    updated_at: '',
  },
};

describe('AuthProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    onAuthStateChangeMock.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
  });

  it('sets contextStatus to error and logs when getSession rejects', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    getSessionMock.mockRejectedValueOnce(new Error('network down'));

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('error');
    });

    expect(screen.getByTestId('user').textContent).toBe('none');
    expect(screen.getByTestId('profile').textContent).toBe('none');
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('clears the previous profile and sets error when switching to a user whose context fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let authStateChangeCb: ((event: string, session: Session | null) => void) | null = null;
    onAuthStateChangeMock.mockImplementationOnce(
      (cb: (event: string, session: Session | null) => void) => {
        authStateChangeCb = cb;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    );

    getSessionMock.mockResolvedValueOnce({ data: { session: sampleSession } });
    fetchMyContextMock.mockResolvedValueOnce({
      profile: { id: 'profile-1', email: 'pii-secret@example.com', phone: '+91-9999999999' },
      memberships: [sampleMembership],
      pending_invitations: [],
      disabled_memberships: [],
    });

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('profile').textContent).toBe('profile-1');
    });

    fetchMyContextMock.mockRejectedValue({ status: 403, message: 'forbidden' });
    act(() => {
      authStateChangeCb?.('SIGNED_IN', {
        user: { id: 'user-2' },
      } as unknown as Session);
    });

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('error');
      expect(screen.getByTestId('profile').textContent).toBe('none');
    });

    expect(screen.getByTestId('memberships').textContent).toBe('0');
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('does not show the global loader on TOKEN_REFRESHED and keeps last known good context on transient failure', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let authStateChangeCb: ((event: string, session: Session | null) => void) | null = null;
    onAuthStateChangeMock.mockImplementationOnce(
      (cb: (event: string, session: Session | null) => void) => {
        authStateChangeCb = cb;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    );

    const seenStatuses: string[] = [];
    getSessionMock.mockResolvedValueOnce({ data: { session: sampleSession } });
    fetchMyContextMock.mockResolvedValueOnce({
      profile: { id: 'profile-1', email: 'pii-secret@example.com', phone: '+91-9999999999' },
      memberships: [sampleMembership],
      pending_invitations: [],
      disabled_memberships: [],
    });

    render(
      <AuthProvider>
        <AuthProbe
          onReady={(ctx) => {
            seenStatuses.push(ctx.contextStatus);
          }}
        />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('ready');
      expect(screen.getByTestId('org').textContent).toBe('org-1');
    });

    seenStatuses.length = 0;
    let resolveRefresh!: (v: unknown) => void;
    fetchMyContextMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRefresh = resolve;
        }),
    );

    act(() => {
      authStateChangeCb?.('TOKEN_REFRESHED', sampleSession);
    });

    expect(seenStatuses).not.toContain('loading');
    expect(screen.getByTestId('org').textContent).toBe('org-1');

    await act(async () => {
      resolveRefresh({
        profile: { id: 'profile-1' },
        memberships: [sampleMembership],
        pending_invitations: [],
        disabled_memberships: [],
      });
    });

    expect(screen.getByTestId('status').textContent).toBe('ready');
    expect(screen.getByTestId('memberships').textContent).toBe('1');
    errorSpy.mockRestore();
  });

  it('clears cached context, stored active org id, and auth state on signOut even if authSignOut throws', async () => {
    window.localStorage.setItem(ACTIVE_ORG_STORAGE_KEY, 'org-2');
    getSessionMock.mockResolvedValueOnce({ data: { session: sampleSession } });
    fetchMyContextMock.mockResolvedValueOnce({
      profile: { id: 'profile-1', email: 'pii-secret@example.com', phone: '+91-9999999999' },
      memberships: [
        sampleMembership,
        {
          ...sampleMembership,
          id: 'm2',
          organization_id: 'org-2',
          role: 'warehouse_manager' as const,
          organization: {
            id: 'org-2',
            name: 'Beta',
            organization_code: 'beta',
            created_at: '',
            updated_at: '',
          },
        },
      ],
      pending_invitations: [],
      disabled_memberships: [],
    });
    authSignOutMock.mockRejectedValueOnce(new Error('signOut failed'));

    let latestAuth: ReturnType<typeof useAuth> | null = null;
    render(
      <AuthProvider>
        <AuthProbe
          onReady={(ctx) => {
            latestAuth = ctx;
          }}
        />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('org').textContent).toBe('org-2');
    });
    expect(window.localStorage.getItem(AUTH_CONTEXT_CACHE_KEY)).not.toBeNull();
    const cachedRaw = window.localStorage.getItem(AUTH_CONTEXT_CACHE_KEY) ?? '';
    expect(cachedRaw).not.toContain('pii-secret@example.com');

    let caught: unknown = null;
    await act(async () => {
      try {
        await latestAuth?.signOut();
      } catch (error) {
        caught = error;
      }
    });

    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error).message).toBe('signOut failed');
    expect(window.localStorage.getItem(ACTIVE_ORG_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(AUTH_CONTEXT_CACHE_KEY)).toBeNull();
    expect(screen.getByTestId('user').textContent).toBe('none');
    expect(screen.getByTestId('profile').textContent).toBe('none');
    expect(screen.getByTestId('org').textContent).toBe('none');
    expect(screen.getByTestId('memberships').textContent).toBe('0');
  });
});
