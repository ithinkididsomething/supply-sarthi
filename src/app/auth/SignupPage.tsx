import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { FormField } from '@/components/forms/FormField';
import { mapAppError } from '@/lib/errors';
import { signUpWithPassword } from '@/services/auth.service';

export function SignupPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorKey(null);
    setSubmitting(true);
    try {
      await signUpWithPassword(email.trim(), password, fullName.trim());
      setSuccess(true);
    } catch (err) {
      setErrorKey(mapAppError(err).messageKey);
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="space-y-4 text-center">
        <p className="rounded-md border border-[var(--color-success-border)] bg-[var(--color-success-bg)] px-3 py-2 text-sm text-[var(--color-success)]">
          {t('auth.signupSuccess')}
        </p>
        <Link
          to="/login"
          className="inline-block text-sm font-medium text-[var(--color-primary)] hover:underline"
        >
          {t('auth.backToLogin')}
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      {errorKey ? (
        <div
          role="alert"
          className="rounded-md border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-sm text-[var(--color-critical)]"
        >
          {t(errorKey)}
        </div>
      ) : null}

      <FormField id="signup-name" label={t('auth.fullName')} required>
        <input
          id="signup-name"
          type="text"
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
        />
      </FormField>

      <FormField id="signup-email" label={t('auth.email')} required>
        <input
          id="signup-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
        />
      </FormField>

      <FormField id="signup-password" label={t('auth.password')} required>
        <input
          id="signup-password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
        />
      </FormField>

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-primary-foreground)] hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
      >
        {submitting ? t('auth.signingUp') : t('auth.signUp')}
      </button>

      <div className="text-center text-xs text-[var(--color-text-muted)]">
        <Link to="/login" className="hover:underline">
          {t('auth.haveAccount')}
        </Link>
      </div>
    </form>
  );
}
