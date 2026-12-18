import { AlertCircle, Inbox } from 'lucide-react';
import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Skeleton } from '@/components/ui/Skeleton';

export function LoadingState({ message }: { message?: string }) {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      aria-live="polite"
      className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-5 w-20" />
      </div>
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-3/4" />
      <p className="sr-only">{message ?? t('states.loading')}</p>
    </div>
  );
}

export interface EmptyStateProps {
  title?: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] p-8 text-center">
      <Inbox className="h-8 w-8 text-[var(--color-text-subtle)]" aria-hidden="true" />
      <h3 className="mt-3 text-sm font-semibold text-[var(--color-text)]">
        {title ?? t('states.emptyTitle')}
      </h3>
      <p className="mt-1 max-w-sm text-sm text-[var(--color-text-muted)]">
        {description ?? t('states.emptyDescription')}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export function ErrorState({ title, message, onRetry }: ErrorStateProps) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-lg border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)]/40 p-8 text-center"
    >
      <AlertCircle className="h-8 w-8 text-[var(--color-critical)]" aria-hidden="true" />
      <h3 className="mt-3 text-sm font-semibold text-[var(--color-critical)]">
        {title ?? t('states.errorTitle')}
      </h3>
      <p className="mt-1 max-w-sm text-sm text-[var(--color-text-muted)]">
        {message ?? t('errors.database')}
      </p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-md bg-[var(--color-primary)] px-3.5 py-1.5 text-sm font-medium text-[var(--color-primary-foreground)] hover:bg-[var(--color-primary-hover)]"
        >
          {t('actions.retry')}
        </button>
      ) : null}
    </div>
  );
}
