import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { FormField } from '@/components/forms/FormField';
import { mapAppError } from '@/lib/errors';
import { resendConfirmationEmail, signInWithPassword } from '@/services/auth.service';

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, authCallbackErrorKey, clearAuthCallbackError, signInDemo } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [resendSent, setResendSent] = useState(false);
  const [resending, setResending] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/" replace />;
  }

  const activeErrorKey = errorKey ?? authCallbackErrorKey ?? null;

  const handleResendConfirmation = async () => {
    const trimmed = email.trim();
    if (!trimmed) {
      return;
    }
    setResending(true);
    setResendSent(false);
    try {
      await resendConfirmationEmail(trimmed);
      setResendSent(true);
    } catch (err) {
      setErrorKey(mapAppError(err).messageKey);
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorKey(null);
    setResendSent(false);
    clearAuthCallbackError?.();
    setSubmitting(true);
    try {
      await signInWithPassword(email.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setErrorKey(mapAppError(err).messageKey);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      {activeErrorKey ? (
        <div
          role="alert"
          className="space-y-2 rounded-md border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-sm text-[var(--color-critical)]"
        >
          <p>{t(activeErrorKey)}</p>
          {activeErrorKey === 'errors.emailNotConfirmed' && email.trim() ? (
            <button
              type="button"
              disabled={resending}
              onClick={() => void handleResendConfirmation()}
              className="text-xs font-semibold underline disabled:opacity-50"
            >
              {resending ? t('auth.resendingConfirmation') : t('auth.resendConfirmation')}
            </button>
          ) : null}
        </div>
      ) : null}

      {resendSent ? (
        <p className="rounded-md border border-[var(--color-success-border)] bg-[var(--color-success-bg)] px-3 py-2 text-sm text-[var(--color-success)]">
          {t('auth.confirmationResent')}
        </p>
      ) : null}

      <FormField id="login-email" label={t('auth.email')} required>
        <input
          id="login-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
        />
      </FormField>

      <FormField id="login-password" label={t('auth.password')} required>
        <input
          id="login-password"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
        />
      </FormField>

      <button
        type="submit"
        disabled={submitting}
        className="w-full cursor-pointer rounded-lg bg-[var(--color-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--color-primary-foreground)] shadow-sm transition-colors hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
      >
        {submitting ? t('auth.signingIn') : t('auth.signIn')}
      </button>

      <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
        <Link to="/reset-password" className="hover:underline">
          {t('auth.forgotPassword')}
        </Link>
        <Link to="/signup" className="font-medium text-[var(--color-primary)] hover:underline">
          {t('auth.noAccount')}
        </Link>
      </div>

      {signInDemo ? (
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={() => {
              signInDemo('warehouse_manager');
              navigate('/', { replace: true });
            }}
            className="cursor-pointer rounded px-2 py-0.5 text-[11px] font-medium text-[var(--color-text-subtle)] opacity-75 transition-opacity hover:underline hover:opacity-100"
          >
            {t('auth.demoLogin')}
          </button>
        </div>
      ) : null}
    </form>
  );
}
