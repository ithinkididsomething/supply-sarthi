import { type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { UnauthorizedPage } from '@/app/auth/UnauthorizedPage';
import { LoadingState } from '@/components/feedback/StateViews';
import { hasAnyPermission, type Permission } from '@/lib/permissions';

export function ProtectedRoute({ requireOrg = true }: { requireOrg?: boolean }) {
  const { user, memberships, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)] p-6">
        <LoadingState />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requireOrg && memberships.length === 0 && location.pathname !== '/onboarding') {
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
  const { activeRole, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingState />;
  }

  if (!hasAnyPermission(activeRole, permissions)) {
    return <UnauthorizedPage />;
  }

  return <>{children}</>;
}
