import { type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { UnauthorizedPage } from '@/app/auth/UnauthorizedPage';
import {
  ErrorState,
  FullPageErrorState,
  LoadingState,
  MembershipNoticeState,
} from '@/components/feedback/StateViews';
import { hasAnyPermission, type Permission } from '@/lib/permissions';

export function ProtectedRoute({ requireOrg = true }: { requireOrg?: boolean }) {
  const {
    user,
    memberships,
    pendingInvitations,
    disabledMemberships,
    contextStatus,
    contextError,
    retryLoadContext,
    signOut,
  } = useAuth();
  const location = useLocation();

  if (contextStatus === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)] p-6">
        <LoadingState />
      </div>
    );
  }

  if (contextStatus === 'error') {
    return (
      <FullPageErrorState
        message={contextError}
        onRetry={() => void retryLoadContext()}
        onSignOut={user ? () => void signOut() : undefined}
      />
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requireOrg && memberships.length === 0 && location.pathname !== '/onboarding') {
    if (pendingInvitations.length > 0) {
      return (
        <MembershipNoticeState
          variant="invited"
          organizationNames={pendingInvitations
            .map((m) => m.organization?.name)
            .filter((name): name is string => Boolean(name))}
          onRetry={() => void retryLoadContext()}
          onSignOut={() => void signOut()}
        />
      );
    }

    if (disabledMemberships.length > 0) {
      return (
        <MembershipNoticeState
          variant="disabled"
          organizationNames={disabledMemberships
            .map((m) => m.organization?.name)
            .filter((name): name is string => Boolean(name))}
          onRetry={() => void retryLoadContext()}
          onSignOut={() => void signOut()}
        />
      );
    }

    return <Navigate to="/onboarding" replace />;
  }

  return <Outlet />;
}

export function RoleGuard({
  permissions,
  children,
}: {
  permissions: readonly Permission[];
  children: ReactNode;
}) {
  const { activeRole, contextStatus, contextError, retryLoadContext } = useAuth();

  if (contextStatus === 'loading') {
    return <LoadingState />;
  }

  if (contextStatus === 'error') {
    return (
      <ErrorState
        message={contextError ?? undefined}
        onRetry={() => void retryLoadContext()}
      />
    );
  }

  if (!hasAnyPermission(activeRole, permissions)) {
    return <UnauthorizedPage />;
  }

  return <>{children}</>;
}
