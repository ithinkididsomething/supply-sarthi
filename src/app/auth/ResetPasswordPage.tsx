import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { FormField } from '@/components/forms/FormField';
import { mapAppError } from '@/lib/errors';
import { requestPasswordReset } from '@/services/auth.service';

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorKey(null);
    setSubmitting(true);
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
    } catch (err) {
      setErrorKey(mapAppError(err).messageKey);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      <h2 className="text-base font-semibold text-[var(--color-text)]">
        {t('auth.resetPasswordTitle')}
      </h2>

      {errorKey ? (
        <div
          role="alert"
          className="rounded-md border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-sm text-[var(--color-critical)]"
        >
          {t(errorKey)}
        </div>
      ) : null}

      {sent ? (
        <p className="rounded-md border border-[var(--color-success-border)] bg-[var(--color-success-bg)] px-3 py-2 text-sm text-[var(--color-success)]">
          {t('auth.resetPasswordSent')}
        </p>
      ) : (
        <>
          <FormField id="reset-email" label={t('auth.email')} required>
            <input
              id="reset-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
            />
          </FormField>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-primary-foreground)] hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
          >
            {t('auth.resetPasswordAction')}
          </button>
        </>
      )}

      <div className="text-center text-xs text-[var(--color-text-muted)]">
        <Link to="/login" className="hover:underline">
          {t('auth.backToLogin')}
        </Link>
      </div>
    </form>
  );
}
