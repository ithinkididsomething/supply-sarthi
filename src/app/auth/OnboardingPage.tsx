import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import {
  ErrorState,
  LoadingState,
  MembershipNoticeState,
} from '@/components/feedback/StateViews';
import { FormField } from '@/components/forms/FormField';
import { mapAppError } from '@/lib/errors';
import { createOrganization } from '@/services/organization.service';

export function OnboardingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    memberships,
    pendingInvitations,
    disabledMemberships,
    contextStatus,
    contextError,
    refreshAuthContext,
    retryLoadContext,
    setActiveOrgId,
    signOut,
  } = useAuth();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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

  if (memberships.length > 0) {
    return <Navigate to="/" replace />;
  }

  if (pendingInvitations.length > 0) {
    return (
      <MembershipNoticeState
        variant="invited"
        organizationNames={pendingInvitations
          .map((m) => m.organization?.name)
          .filter((n): n is string => Boolean(n))}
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
          .filter((n): n is string => Boolean(n))}
        onRetry={() => void retryLoadContext()}
        onSignOut={() => void signOut()}
      />
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorKey(null);
    setSubmitting(true);
    try {
      const org = await createOrganization(name.trim(), code.trim() || undefined);
      setActiveOrgId(org.id);
      await refreshAuthContext();
      navigate('/', { replace: true });
    } catch (err) {
      setErrorKey(mapAppError(err).messageKey);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-[var(--color-text)]">{t('onboarding.title')}</h2>
      <p className="mt-1 text-sm text-[var(--color-text-muted)]">{t('onboarding.subtitle')}</p>

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
        {errorKey ? (
          <div
            role="alert"
            className="rounded-md border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-sm text-[var(--color-critical)]"
          >
            {t(errorKey)}
          </div>
        ) : null}

        <FormField id="org-name" label={t('onboarding.orgNameLabel')} required>
          <input
            id="org-name"
            type="text"
            required
            minLength={2}
            maxLength={120}
            placeholder={t('onboarding.orgNamePlaceholder')}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
          />
        </FormField>

        <FormField id="org-code" label={t('onboarding.orgCodeLabel')}>
          <input
            id="org-code"
            type="text"
            placeholder={t('onboarding.orgCodePlaceholder')}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
          />
        </FormField>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-primary-foreground)] hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
        >
          {submitting ? t('onboarding.submitting') : t('onboarding.submit')}
        </button>
      </form>
    </div>
  );
}
