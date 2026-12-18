import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router-dom';
import { APP_LOGO_SRC, APP_NAME } from '@/lib/config/brand';

export function AuthLayout() {
  const { t } = useTranslation();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--color-bg)] px-4 py-8">
      <div className="w-full max-w-md rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src={APP_LOGO_SRC}
            alt={APP_NAME}
            width={56}
            height={56}
            className="mb-3 h-14 w-14 rounded-xl bg-white object-contain p-1 shadow-xs ring-1 ring-[var(--color-border)]"
          />
          <h1 className="text-xl font-bold text-[var(--color-primary)]">{t('pages.authTitle')}</h1>
          <p className="mt-1 text-sm text-[var(--color-text-muted)]">{t('pages.authSubtitle')}</p>
        </div>
        <Outlet />
      </div>
    </div>
  );
}
