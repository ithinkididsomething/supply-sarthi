import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { StatusBadge, type SemanticStatus } from '@/components/feedback/StatusBadge';
import { FormField } from '@/components/forms/FormField';
import { PageHeader } from '@/components/navigation/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { mapAppError } from '@/lib/errors';
import {
  getRoleDisplayKey,
  hasPermission,
  PRIMARY_ROLES,
  type AppRole,
} from '@/lib/permissions';
import type { MembershipStatus } from '@/lib/supabase/database.types';
import {
  addOrganizationMember,
  fetchOrganizationMembers,
  type OrganizationMemberDetail,
  setMemberRole,
  setMemberStatus,
} from '@/services/organization.service';

const STATUS_TO_SEMANTIC: Record<MembershipStatus, SemanticStatus> = {
  active: 'healthy',
  invited: 'pending',
  disabled: 'inactive',
};

export function UserManagementPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole, isDemoSession } = useAuth();
  const { pushToast } = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [actionErrorKey, setActionErrorKey] = useState<string | null>(null);
  const [confirmDisableTarget, setConfirmDisableTarget] =
    useState<OrganizationMemberDetail | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<AppRole>('inventory_staff');
  const [newStatus, setNewStatus] = useState<MembershipStatus>('active');

  const canManageUsers = hasPermission(activeRole, 'settings:users:write');
  const orgId = activeOrg?.id ?? '';

  const membersQuery = useQuery({
    queryKey: ['organization-members', orgId, page, search],
    queryFn: () => fetchOrganizationMembers(orgId, page, 20, search),
    enabled: Boolean(orgId),
  });

  const addMemberMutation = useMutation({
    mutationFn: () =>
      addOrganizationMember({
        orgId,
        fullName: newName,
        email: newEmail,
        role: newRole,
        status: newStatus,
      }),
    onSuccess: (member) => {
      setShowAddForm(false);
      setNewName('');
      setNewEmail('');
      setActionErrorKey(null);
      pushToast({
        title: t('adminControls.memberAdded', { name: member.profile?.full_name || member.profile?.email }),
        variant: 'success',
      });
      void queryClient.invalidateQueries({ queryKey: ['organization-members', orgId] });
    },
    onError: (err) => setActionErrorKey(mapAppError(err).messageKey),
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

  const handleAddSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) return;
    addMemberMutation.mutate();
  };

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
            {PRIMARY_ROLES.map((r) => (
              <option key={r} value={r}>
                {t(getRoleDisplayKey(r))}
              </option>
            ))}
          </select>
        ) : (
          <span>{t(getRoleDisplayKey(row.role))}</span>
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
    <div className="space-y-4">
      <PageHeader
        title={t('settings.usersTitle')}
        description={t('settings.usersDescription')}
        actions={
          canManageUsers ? (
            <Button size="sm" onClick={() => setShowAddForm((prev) => !prev)}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {t('adminControls.addMember')}
            </Button>
          ) : undefined
        }
      />

      {showAddForm && canManageUsers ? (
        <form
          onSubmit={handleAddSubmit}
          className="grid gap-4 rounded-lg border border-[var(--color-primary)]/30 bg-[var(--color-surface)] p-5 shadow-xs sm:grid-cols-2 lg:grid-cols-4"
        >
          <FormField id="new-member-name" label={t('settings.memberName')} required>
            <input
              id="new-member-name"
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
            />
          </FormField>
          <FormField id="new-member-email" label={t('settings.memberEmail')} required>
            <input
              id="new-member-email"
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
            />
          </FormField>
          <FormField id="new-member-role" label={t('settings.memberRole')} required>
            <select
              id="new-member-role"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as AppRole)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
            >
              {PRIMARY_ROLES.map((r) => (
                <option key={r} value={r}>
                  {t(getRoleDisplayKey(r))}
                </option>
              ))}
            </select>
          </FormField>
          <FormField id="new-member-status" label={t('settings.memberStatus')}>
            <select
              id="new-member-status"
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value as MembershipStatus)}
              className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
            >
              <option value="active">{t('membershipStatus.active')}</option>
              <option value="invited">{t('membershipStatus.invited')}</option>
            </select>
          </FormField>
          <div className="flex flex-wrap justify-end gap-2 sm:col-span-2 lg:col-span-4">
            {isDemoSession ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setNewName('Rohan Verma');
                  setNewEmail(`rohan.${Math.floor(100 + Math.random() * 900)}@supplysarthi.local`);
                  setNewRole('logistics_staff');
                  setNewStatus('active');
                }}
              >
                {t('demoTools.prefill')}
              </Button>
            ) : null}
            <Button type="button" variant="ghost" onClick={() => setShowAddForm(false)}>
              {t('actions.cancel')}
            </Button>
            <Button type="submit" isLoading={addMemberMutation.isPending}>
              {t('adminControls.addMember')}
            </Button>
          </div>
        </form>
      ) : null}

      {actionErrorKey ? (
        <div
          role="alert"
          className="rounded-md border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-sm text-[var(--color-critical)]"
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
