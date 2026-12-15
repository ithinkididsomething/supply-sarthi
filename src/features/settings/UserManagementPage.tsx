import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { StatusBadge, type SemanticStatus } from '@/components/feedback/StatusBadge';
import { PageHeader } from '@/components/navigation/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { mapAppError } from '@/lib/errors';
import { hasPermission, type AppRole } from '@/lib/permissions';
import type { MembershipStatus } from '@/lib/supabase/database.types';
import {
  fetchOrganizationMembers,
  type OrganizationMemberDetail,
  setMemberRole,
  setMemberStatus,
} from '@/services/organization.service';

const ALL_ROLES: readonly AppRole[] = [
  'admin',
  'warehouse_manager',
  'inventory_staff',
  'logistics_staff',
  'viewer',
];

const STATUS_TO_SEMANTIC: Record<MembershipStatus, SemanticStatus> = {
  active: 'healthy',
  invited: 'pending',
  disabled: 'inactive',
};

export function UserManagementPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [actionErrorKey, setActionErrorKey] = useState<string | null>(null);
  const [confirmDisableTarget, setConfirmDisableTarget] =
    useState<OrganizationMemberDetail | null>(null);

  const canManageUsers = hasPermission(activeRole, 'settings:users:write');
  const orgId = activeOrg?.id ?? '';

  const membersQuery = useQuery({
    queryKey: ['organization-members', orgId, page, search],
    queryFn: () => fetchOrganizationMembers(orgId, page, 20, search),
    enabled: Boolean(orgId),
  });

  const roleMutation = useMutation({
    mutationFn: ({ targetUserId, role }: { targetUserId: string; role: AppRole }) =>
      setMemberRole(orgId, targetUserId, role),
    onSuccess: () => {
      setActionErrorKey(null);
      void queryClient.invalidateQueries({ queryKey: ['organization-members', orgId] });
    },
    onError: (err) => setActionErrorKey(mapAppError(err).messageKey),
  });

  const statusMutation = useMutation({
    mutationFn: ({ targetUserId, status }: { targetUserId: string; status: MembershipStatus }) =>
      setMemberStatus(orgId, targetUserId, status),
    onSuccess: () => {
      setActionErrorKey(null);
      setConfirmDisableTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['organization-members', orgId] });
    },
    onError: (err) => {
      setConfirmDisableTarget(null);
      setActionErrorKey(mapAppError(err).messageKey);
    },
  });

  const columns: DataTableColumn<OrganizationMemberDetail>[] = [
    {
      key: 'name',
      header: t('settings.memberName'),
      render: (row) => row.profile?.full_name || row.profile?.email || row.user_id,
    },
    {
      key: 'email',
      header: t('settings.memberEmail'),
      render: (row) => row.profile?.email ?? '',
    },
    {
      key: 'role',
      header: t('settings.memberRole'),
      render: (row) =>
        canManageUsers ? (
          <select
            aria-label={t('settings.memberRole')}
            value={row.role}
            disabled={roleMutation.isPending}
            onChange={(e) =>
              roleMutation.mutate({
                targetUserId: row.user_id,
                role: e.target.value as AppRole,
              })
            }
            className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-xs text-[var(--color-text)]"
          >
            {ALL_ROLES.map((r) => (
              <option key={r} value={r}>
                {t(`roles.${r}`)}
              </option>
            ))}
          </select>
        ) : (
          <span>{t(`roles.${row.role}`)}</span>
        ),
    },
    {
      key: 'status',
      header: t('settings.memberStatus'),
      render: (row) => (
        <StatusBadge
          status={STATUS_TO_SEMANTIC[row.status]}
          label={t(`membershipStatus.${row.status}`)}
        />
      ),
    },
  ];

  return (
    <div>
      <PageHeader title={t('settings.usersTitle')} description={t('settings.usersDescription')} />

      {actionErrorKey ? (
        <div
          role="alert"
          className="mb-4 rounded-md border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-sm text-[var(--color-critical)]"
        >
          {t(actionErrorKey)}
        </div>
      ) : null}

      <DataTable
        rows={membersQuery.data?.rows ?? []}
        columns={columns}
        getRowId={(row) => row.id}
        isLoading={membersQuery.isLoading}
        errorMessage={membersQuery.error ? t(mapAppError(membersQuery.error).messageKey) : undefined}
        onRetry={() => void membersQuery.refetch()}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        page={page}
        pageSize={20}
        totalCount={membersQuery.data?.total ?? 0}
        onPageChange={setPage}
        rowActions={
          canManageUsers
            ? (row) =>
                row.status === 'active' ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDisableTarget(row)}
                    className="rounded-md border border-[var(--color-border)] px-2.5 py-1 text-xs font-medium text-[var(--color-critical)] hover:bg-[var(--color-critical-bg)]"
                  >
                    {t('settings.disableMember')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      statusMutation.mutate({ targetUserId: row.user_id, status: 'active' })
                    }
                    className="rounded-md border border-[var(--color-border)] px-2.5 py-1 text-xs font-medium text-[var(--color-success)] hover:bg-[var(--color-success-bg)]"
                  >
                    {t('settings.enableMember')}
                  </button>
                )
            : undefined
        }
      />

      <ConfirmDialog
        open={Boolean(confirmDisableTarget)}
        title={t('settings.confirmDisableTitle')}
        description={t('settings.confirmDisableDescription')}
        destructive
        loading={statusMutation.isPending}
        onCancel={() => setConfirmDisableTarget(null)}
        onConfirm={() => {
          if (confirmDisableTarget) {
            statusMutation.mutate({
              targetUserId: confirmDisableTarget.user_id,
              status: 'disabled',
            });
          }
        }}
      />
    </div>
  );
}
