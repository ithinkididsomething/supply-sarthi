import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { FormField } from '@/components/forms/FormField';
import { PageHeader } from '@/components/navigation/PageHeader';
import { mapAppError } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import { updateOrganization } from '@/services/organization.service';

export function OrganizationSettingsPage() {
  const { t } = useTranslation();
  const { activeOrg, activeRole, refreshAuthContext } = useAuth();
  const [draftName, setDraftName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const name = draftName ?? activeOrg?.name ?? '';
  const canEdit = hasPermission(activeRole, 'settings:org:write');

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

  return (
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
  );
}
