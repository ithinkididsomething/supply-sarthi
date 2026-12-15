import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router-dom';

export function AuthLayout() {
  const { t } = useTranslation();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--color-bg)] px-4 py-8">
      <div className="w-full max-w-md rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-sm">
        <div className="mb-6 text-center">
          <h1 className="text-xl font-bold text-[var(--color-primary)]">{t('pages.authTitle')}</h1>
          <p className="mt-1 text-sm text-[var(--color-text-muted)]">{t('pages.authSubtitle')}</p>
        </div>
        <Outlet />
      </div>
    </div>
  );
}
