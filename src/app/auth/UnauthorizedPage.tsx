import { ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export function UnauthorizedPage() {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-10 text-center shadow-xs">
      <ShieldAlert className="h-10 w-10 text-[var(--color-critical)]" aria-hidden="true" />
      <h2 className="mt-3 text-lg font-semibold text-[var(--color-text)]">
        {t('unauthorized.title')}
      </h2>
      <p className="mt-1 max-w-md text-sm text-[var(--color-text-muted)]">
        {t('unauthorized.description')}
      </p>
      <Link
        to="/"
        className="mt-5 rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-primary-foreground)] hover:bg-[var(--color-primary-hover)]"
      >
        {t('unauthorized.backHome')}
      </Link>
    </div>
  );
}
