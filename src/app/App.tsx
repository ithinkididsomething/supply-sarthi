import { ServerOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppProviders } from '@/app/providers';
import { AppRouter } from '@/app/router';

function BackendNotConnectedScreen() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)] p-6 text-center text-[var(--color-text)]">
      <div className="max-w-md rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-md)]">
        <ServerOff className="mx-auto h-10 w-10 text-[var(--color-warning)]" aria-hidden="true" />
        <h1 className="mt-4 text-lg font-semibold">{t('offline.notConnectedTitle')}</h1>
        <p className="mt-2 text-sm text-[var(--color-text-muted)]">
          {t('offline.notConnectedBody')}
        </p>
      </div>
    </div>
  );
}

export function App() {
  const isUnconfigured =
    import.meta.env.VITE_SUPABASE_URL === 'UNCONFIGURED' ||
    import.meta.env.VITE_SUPABASE_ANON_KEY === 'UNCONFIGURED';

  return (
    <AppProviders>
      {isUnconfigured ? <BackendNotConnectedScreen /> : <AppRouter />}
    </AppProviders>
  );
}

export default App;
