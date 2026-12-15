import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { FormField } from '@/components/forms/FormField';
import { mapAppError } from '@/lib/errors';
import { signInWithPassword } from '@/services/auth.service';

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorKey(null);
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
      {errorKey ? (
        <div
          role="alert"
          className="rounded-md border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-sm text-[var(--color-critical)]"
        >
          {t(errorKey)}
        </div>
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
        className="w-full rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-primary-foreground)] hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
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
    </form>
  );
}
