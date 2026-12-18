import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus, SlidersHorizontal } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { FormField } from '@/components/forms/FormField';
import { PageHeader } from '@/components/navigation/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import { updateOrganization } from '@/services/organization.service';
import {
  createWarehouse,
  fetchWarehouses,
  updateWarehouse,
  warehouseKeys,
  type WarehouseRow,
} from '@/services/warehouse.service';

interface OrgDefaults {
  expiryWarningDays: number;
  lowStockThreshold: number;
  requireCvReview: boolean;
}

const DEFAULTS_STORAGE_PREFIX = 'ss_org_defaults_';

function loadDefaults(orgId: string): OrgDefaults {
  try {
    const raw = window.localStorage.getItem(`${DEFAULTS_STORAGE_PREFIX}${orgId}`);
    if (raw) return JSON.parse(raw) as OrgDefaults;
  } catch {
    // ignore storage errors
  }
  return { expiryWarningDays: 14, lowStockThreshold: 50, requireCvReview: true };
}

export function OrganizationSettingsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, activeRole, isDemoSession, refreshAuthContext } = useAuth();
  const { pushToast } = useToast();
  const orgId = activeOrg?.id ?? '';
  const canEdit = hasPermission(activeRole, 'settings:org:write');

  const [draftName, setDraftName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const [showBranchForm, setShowBranchForm] = useState(false);
  const [branchName, setBranchName] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchLat, setBranchLat] = useState('');
  const [branchLng, setBranchLng] = useState('');

  const [defaults, setDefaults] = useState<OrgDefaults>(() => loadDefaults(orgId));

  const name = draftName ?? activeOrg?.name ?? '';

  const warehousesQuery = useQuery({
    queryKey: warehouseKeys.list(orgId, 1, ''),
    queryFn: () => fetchWarehouses(orgId, 1, 50),
    enabled: Boolean(orgId),
  });

  const createBranchMutation = useMutation({
    mutationFn: () =>
      createWarehouse({
        organization_id: orgId,
        name: branchName,
        warehouse_code: branchCode,
        address: branchAddress,
        latitude: branchLat ? Number(branchLat) : null,
        longitude: branchLng ? Number(branchLng) : null,
      }),
    onSuccess: (wh) => {
      setShowBranchForm(false);
      setBranchName('');
      setBranchCode('');
      setBranchAddress('');
      setBranchLat('');
      setBranchLng('');
      pushToast({ title: t('adminControls.branchAdded', { name: wh.name }), variant: 'success' });
      void queryClient.invalidateQueries({ queryKey: warehouseKeys.all });
    },
    onError: (err) => setErrorKey(mapAppError(err).messageKey),
  });

  const toggleBranchMutation = useMutation({
    mutationFn: (wh: WarehouseRow) =>
      updateWarehouse(wh.id, { status: wh.status === 'active' ? 'inactive' : 'active' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: warehouseKeys.all });
    },
    onError: (err) => setErrorKey(mapAppError(err).messageKey),
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !canEdit) {
      return;
    }
    setErrorKey(null);
    setSaved(false);
    setSaving(true);
    try {
      await updateOrganization(activeOrg.id, name.trim());
      await refreshAuthContext();
      setSaved(true);
    } catch (err) {
      setErrorKey(mapAppError(err).messageKey);
    } finally {
      setSaving(false);
    }
  };

  const handleBranchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!branchName.trim() || !branchCode.trim()) return;
    createBranchMutation.mutate();
  };

  const saveDefaults = () => {
    try {
      window.localStorage.setItem(`${DEFAULTS_STORAGE_PREFIX}${orgId}`, JSON.stringify(defaults));
    } catch {
      // ignore storage errors
    }
    pushToast({ title: t('adminControls.defaultsSaved'), variant: 'success' });
  };

  const formatBranchMeta = (code: string, address?: string | null) =>
    `${code}${address ? ` · ${address}` : ''}`;

  return (
    <div className="space-y-6">
      <div className="max-w-xl">
        <PageHeader title={t('settings.orgTitle')} description={t('settings.orgDescription')} />

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-xs"
        >
          {errorKey ? (
            <div
              role="alert"
              className="rounded-md border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-sm text-[var(--color-critical)]"
            >
              {t(errorKey)}
            </div>
          ) : null}

          {saved ? (
            <div
              role="status"
              className="rounded-md border border-[var(--color-success-border)] bg-[var(--color-success-bg)] px-3 py-2 text-sm text-[var(--color-success)]"
            >
              {t('settings.orgSaved')}
            </div>
          ) : null}

          <FormField id="settings-org-name" label={t('settings.orgName')} required>
            <input
              id="settings-org-name"
              type="text"
              required
              disabled={!canEdit}
              value={name}
              onChange={(e) => setDraftName(e.target.value)}
              className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text)] disabled:bg-[var(--color-surface-muted)]"
            />
          </FormField>

          <FormField id="settings-org-code" label={t('settings.orgCode')}>
            <input
              id="settings-org-code"
              type="text"
              disabled
              value={activeOrg?.organization_code ?? ''}
              className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-3 text-sm text-[var(--color-text-muted)]"
            />
          </FormField>

          {canEdit ? (
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-primary-foreground)] hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
            >
              {t('settings.saveOrg')}
            </button>
          ) : null}
        </form>
      </div>

      {/* Branches & Warehouses Management */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{t('adminControls.branchesTitle')}</span>
            </CardTitle>
            <CardDescription>{t('adminControls.branchesDescription')}</CardDescription>
          </div>
          {canEdit ? (
            <Button size="sm" onClick={() => setShowBranchForm((prev) => !prev)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('adminControls.addBranch')}
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          {showBranchForm && canEdit ? (
            <form
              onSubmit={handleBranchSubmit}
              className="grid gap-3 rounded-lg border border-[var(--color-primary)]/30 bg-[var(--color-surface-muted)]/40 p-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              <FormField id="branch-name" label={t('adminControls.branchName')} required>
                <input
                  id="branch-name"
                  required
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="branch-code" label={t('adminControls.branchCode')} required>
                <input
                  id="branch-code"
                  required
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="branch-address" label={t('adminControls.branchAddress')}>
                <input
                  id="branch-address"
                  value={branchAddress}
                  onChange={(e) => setBranchAddress(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="branch-lat" label={t('shipmentForm.destLat')}>
                <input
                  id="branch-lat"
                  type="number"
                  step="any"
                  value={branchLat}
                  onChange={(e) => setBranchLat(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="branch-lng" label={t('shipmentForm.destLng')}>
                <input
                  id="branch-lng"
                  type="number"
                  step="any"
                  value={branchLng}
                  onChange={(e) => setBranchLng(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <div className="flex flex-wrap items-end justify-end gap-2">
                {isDemoSession ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setBranchName('Hyderabad Distribution Hub');
                      setBranchCode(`HYD-${Math.floor(10 + Math.random() * 89)}`);
                      setBranchAddress('HITEC City Logistics Park, Telangana');
                      setBranchLat('17.4486');
                      setBranchLng('78.3908');
                    }}
                  >
                    {t('demoTools.prefill')}
                  </Button>
                ) : null}
                <Button type="button" variant="ghost" onClick={() => setShowBranchForm(false)}>
                  {t('actions.cancel')}
                </Button>
                <Button type="submit" isLoading={createBranchMutation.isPending}>
                  {t('actions.save')}
                </Button>
              </div>
            </form>
          ) : null}

          <div className="divide-y divide-[var(--color-border)] text-sm">
            {(warehousesQuery.data?.rows ?? []).map((wh) => (
              <div key={wh.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="font-semibold text-[var(--color-text)]">{wh.name}</div>
                  <div className="text-xs text-[var(--color-text-muted)]">
                    {formatBranchMeta(wh.warehouse_code, wh.address)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    status={wh.status === 'active' ? 'healthy' : 'inactive'}
                    label={wh.status === 'active' ? t('status.healthy') : t('status.inactive')}
                  />
                  {canEdit ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => toggleBranchMutation.mutate(wh)}
                    >
                      {wh.status === 'active'
                        ? t('adminControls.deactivateBranch')
                        : t('adminControls.activateBranch')}
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Platform Operational Defaults */}
      {canEdit ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <SlidersHorizontal className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{t('adminControls.defaultsTitle')}</span>
            </CardTitle>
            <CardDescription>{t('adminControls.defaultsDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField id="default-expiry-days" label={t('adminControls.expiryWarningDays')}>
                <input
                  id="default-expiry-days"
                  type="number"
                  min={1}
                  max={365}
                  value={defaults.expiryWarningDays}
                  onChange={(e) =>
                    setDefaults((d) => ({ ...d, expiryWarningDays: Number(e.target.value) || 14 }))
                  }
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="default-low-stock" label={t('adminControls.lowStockThreshold')}>
                <input
                  id="default-low-stock"
                  type="number"
                  min={1}
                  value={defaults.lowStockThreshold}
                  onChange={(e) =>
                    setDefaults((d) => ({ ...d, lowStockThreshold: Number(e.target.value) || 50 }))
                  }
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <div className="flex items-end">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--color-text)]">
                  <input
                    type="checkbox"
                    checked={defaults.requireCvReview}
                    onChange={(e) =>
                      setDefaults((d) => ({ ...d, requireCvReview: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-[var(--color-border)]"
                  />
                  <span>{t('adminControls.requireCvReview')}</span>
                </label>
              </div>
            </div>
            <div className="flex justify-end">
              <Button size="sm" onClick={saveDefaults}>
                {t('adminControls.saveDefaults')}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
