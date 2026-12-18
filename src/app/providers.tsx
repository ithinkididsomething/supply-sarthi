import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { AuthProvider } from '@/app/AuthProvider';
import { ThemeProvider } from '@/app/ThemeProvider';
import { ErrorBoundary } from '@/components/feedback/ErrorBoundary';
import { ToastProvider } from '@/components/ui/Toast';
import i18n from '@/lib/i18n';

interface HttpLikeError {
  status?: number;
}

function shouldRetryRequest(failureCount: number, error: unknown): boolean {
  if (failureCount >= 3) {
    return false;
  }
  const status = (error as HttpLikeError | null)?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return false;
  }
  return true;
}

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        retry: shouldRetryRequest,
        retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 8_000),
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export interface AppProvidersProps {
  children: ReactNode;
}

export function AppProviders({ children }: AppProvidersProps) {
  const [queryClient] = useState(() => createAppQueryClient());

  return (
    <I18nextProvider i18n={i18n}>
      <ThemeProvider>
        <ErrorBoundary>
          <ToastProvider>
            <QueryClientProvider client={queryClient}>
              <AuthProvider>{children}</AuthProvider>
            </QueryClientProvider>
          </ToastProvider>
        </ErrorBoundary>
      </ThemeProvider>
    </I18nextProvider>
  );
}
